import type { PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError, ValidationError } from '../../errors/AppError';
import { hashPassword } from '../../lib/crypto';
import type { CreateUserInput } from './users.schema';

export interface ProvisionedUserRecord {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly isActive: boolean;
  readonly roles: readonly string[];
  readonly student?: {
    readonly id: string;
    readonly rollNumber: string;
    readonly departmentId: string;
    readonly classId: string;
  };
  readonly faculty?: {
    readonly id: string;
    readonly staffId: string;
    readonly initials: string;
    readonly departmentIds: readonly string[];
  };
}

export interface UsersRepository {
  list(filter?: {
    readonly departmentIds?: readonly string[];
  }): Promise<readonly ProvisionedUserRecord[]>;
  createUser(actorUserId: string, input: CreateUserInput): Promise<ProvisionedUserRecord>;
}

const userSelect = {
  id: true,
  email: true,
  fullName: true,
  isActive: true,
  roleAssignments: { select: { role: { select: { code: true } } } },
  studentProfile: {
    select: { id: true, rollNumber: true, departmentId: true, classId: true },
  },
  facultyProfile: {
    select: {
      id: true,
      staffId: true,
      initials: true,
      departments: { select: { departmentId: true } },
    },
  },
} as const;

type UserRow = {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  roleAssignments: Array<{ role: { code: string } }>;
  studentProfile: { id: string; rollNumber: string; departmentId: string; classId: string } | null;
  facultyProfile: {
    id: string;
    staffId: string;
    initials: string;
    departments: Array<{ departmentId: string }>;
  } | null;
};

function mapUser(row: UserRow): ProvisionedUserRecord {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    isActive: row.isActive,
    roles: [...new Set(row.roleAssignments.map((r) => r.role.code))],
    ...(row.studentProfile ? { student: row.studentProfile } : {}),
    ...(row.facultyProfile
      ? {
          faculty: {
            id: row.facultyProfile.id,
            staffId: row.facultyProfile.staffId,
            initials: row.facultyProfile.initials,
            departmentIds: row.facultyProfile.departments.map((d) => d.departmentId),
          },
        }
      : {}),
  };
}

/** Prisma repository for admin/HOD user, student, and faculty provisioning (no self-signup). */
export function createUsersRepository(prisma: PrismaClient): UsersRepository {
  return {
    async list(filter) {
      const deptIds = filter?.departmentIds ? [...filter.departmentIds] : undefined;
      const rows = await prisma.user.findMany({
        where: deptIds
          ? {
              OR: [
                { studentProfile: { departmentId: { in: deptIds } } },
                { facultyProfile: { departments: { some: { departmentId: { in: deptIds } } } } },
                {
                  roleAssignments: {
                    some: { scopeType: 'DEPARTMENT', scopeId: { in: deptIds } },
                  },
                },
              ],
            }
          : undefined,
        orderBy: { createdAt: 'desc' },
        select: userSelect,
      });
      return rows.map(mapUser);
    },

    async createUser(actorUserId, input) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (existing) throw new ConflictError('A user with this email already exists');

      const role = await prisma.role.findUnique({ where: { code: input.accountType } });
      if (!role) throw new NotFoundError(`Role ${input.accountType} is not configured`);

      if (input.accountType === 'STUDENT') {
        const cls = await prisma.classSection.findUnique({ where: { id: input.classId } });
        if (!cls) throw new NotFoundError('Class not found');
        if (cls.departmentId !== input.departmentId) {
          throw new ValidationError('Student classId does not belong to specified departmentId');
        }
      }

      if (input.accountType === 'FACULTY') {
        const uniqueDepts = [...new Set(input.departmentIds)];
        const count = await prisma.department.count({ where: { id: { in: uniqueDepts } } });
        if (count !== uniqueDepts.length) {
          throw new NotFoundError('One or more faculty departmentIds were not found');
        }
      }

      if (input.accountType === 'DEPARTMENT_ADMIN') {
        const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
        if (!dept) throw new NotFoundError('Department not found');
      }

      const passwordHash = await hashPassword(input.password);
      const scopeType =
        input.accountType === 'STUDENT'
          ? 'CLASS'
          : input.accountType === 'DEPARTMENT_ADMIN'
            ? 'DEPARTMENT'
            : 'CAMPUS';
      const scopeId =
        input.accountType === 'STUDENT'
          ? input.classId
          : input.accountType === 'DEPARTMENT_ADMIN'
            ? input.departmentId
            : '';

      const created = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: normalizedEmail,
            fullName: input.fullName,
            passwordHash,
            mustRotatePassword: true,
            roleAssignments: {
              create: {
                roleId: role.id,
                scopeType,
                scopeId,
                assignedByUserId: actorUserId,
              },
            },
            ...(input.accountType === 'STUDENT'
              ? {
                  studentProfile: {
                    create: {
                      rollNumber: input.rollNumber,
                      departmentId: input.departmentId,
                      classId: input.classId,
                    },
                  },
                }
              : {}),
            ...(input.accountType === 'FACULTY'
              ? {
                  facultyProfile: {
                    create: {
                      staffId: input.staffId,
                      initials: input.initials,
                      designation: input.designation ?? null,
                      departments: {
                        create: [...new Set(input.departmentIds)].map((departmentId, idx) => ({
                          departmentId,
                          isPrimary: idx === 0,
                        })),
                      },
                    },
                  },
                }
              : {}),
          },
          select: userSelect,
        });

        await tx.authAuditLog.create({
          data: {
            actorUserId,
            action: 'USER_PROVISIONED',
            targetType: 'User',
            targetId: user.id,
            metadata: { accountType: input.accountType, scopeType, scopeId },
          },
        });
        return user;
      });

      return mapUser(created);
    },
  };
}
