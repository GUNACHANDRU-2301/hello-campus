import type { PrismaClient } from '@prisma/client';

import { ValidationError } from '../../errors/AppError';
import { hashPassword } from '../../lib/crypto';
import { formatDobDdmmyyyy, parseIsoDateOnly } from '../auth/auth.policy';
import type { CreateUserInput } from './users.schema';
import {
  mapUser,
  type ProvisionedUserRecord,
  userSelect,
  validateUserProvisioningInTx,
} from './users.validation';

export type { ProvisionedUserRecord };

export interface UsersRepository {
  list(filter?: {
    readonly departmentIds?: readonly string[];
  }): Promise<readonly ProvisionedUserRecord[]>;
  createUser(actorUserId: string, input: CreateUserInput): Promise<ProvisionedUserRecord>;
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
      const normalizedCode =
        input.accountType === 'STUDENT'
          ? input.rollNumber.trim().toUpperCase()
          : input.accountType === 'FACULTY'
            ? input.staffId.trim().toUpperCase()
            : null;

      const parsedDob =
        input.accountType === 'STUDENT' ? parseIsoDateOnly(input.dateOfBirth) : null;
      if (input.accountType === 'STUDENT' && !parsedDob) {
        throw new ValidationError('Valid student dateOfBirth (YYYY-MM-DD) is required');
      }
      const passwordHash = await hashPassword(
        input.accountType === 'STUDENT' ? formatDobDdmmyyyy(parsedDob!) : input.password
      );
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
        const { roleId } = await validateUserProvisioningInTx(
          tx,
          input,
          normalizedEmail,
          normalizedCode
        );
        const user = await tx.user.create({
          data: {
            email: normalizedEmail,
            fullName: input.fullName,
            passwordHash,
            mustRotatePassword: true,
            roleAssignments: {
              create: {
                roleId,
                scopeType,
                scopeId,
                assignedByUserId: actorUserId,
              },
            },
            ...(input.accountType === 'STUDENT'
              ? {
                  studentProfile: {
                    create: {
                      rollNumber: normalizedCode!,
                      dateOfBirth: parsedDob!,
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
                      staffId: normalizedCode!,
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
