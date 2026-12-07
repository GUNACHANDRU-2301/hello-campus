import type { Prisma } from '@prisma/client';

import { ConflictError, NotFoundError, ValidationError } from '../../errors/AppError';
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

export const userSelect = {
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

export type UserRow = {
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

/** Maps a Prisma user row into the safe public ProvisionedUserRecord DTO. */
export function mapUser(row: UserRow): ProvisionedUserRecord {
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

/** Verifies referenced department/class entities and enforces global identifier uniqueness in tx. */
export async function validateUserProvisioningInTx(
  tx: Prisma.TransactionClient,
  input: CreateUserInput,
  normalizedEmail: string,
  normalizedCode: string | null
): Promise<{ readonly roleId: string }> {
  const existing = await tx.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) throw new ConflictError('A user with this email already exists');

  if (normalizedCode) {
    const [dupStudent, dupFaculty] = await Promise.all([
      tx.studentProfile.findFirst({
        where: { rollNumber: { equals: normalizedCode, mode: 'insensitive' } },
        select: { id: true },
      }),
      tx.facultyProfile.findFirst({
        where: { staffId: { equals: normalizedCode, mode: 'insensitive' } },
        select: { id: true },
      }),
    ]);
    if (dupStudent || dupFaculty) {
      throw new ConflictError('An account with this register number or staff ID already exists');
    }
  }

  const role = await tx.role.findUnique({ where: { code: input.accountType } });
  if (!role) throw new NotFoundError(`Role ${input.accountType} is not configured`);

  if (input.accountType === 'STUDENT') {
    const cls = await tx.classSection.findUnique({ where: { id: input.classId } });
    if (!cls) throw new NotFoundError('Class not found');
    if (cls.departmentId !== input.departmentId) {
      throw new ValidationError('Student classId does not belong to specified departmentId');
    }
  } else if (input.accountType === 'FACULTY') {
    const uniqueDepts = [...new Set(input.departmentIds)];
    const count = await tx.department.count({ where: { id: { in: uniqueDepts } } });
    if (count !== uniqueDepts.length) {
      throw new NotFoundError('One or more faculty departmentIds were not found');
    }
  } else if (input.accountType === 'DEPARTMENT_ADMIN') {
    const dept = await tx.department.findUnique({ where: { id: input.departmentId } });
    if (!dept) throw new NotFoundError('Department not found');
  }

  return { roleId: role.id };
}
