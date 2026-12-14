import type { Prisma } from '@prisma/client';

import { ConflictError, NotFoundError, ValidationError } from '../../errors/AppError';
import { acquireSortedAdvisoryXactLocks, classLifecycleLockKey } from '../../lib/pgAdvisoryLock';
import type { RoleAssignmentSummary } from '../auth/auth.types';
import type { CreateUserInput } from './users.schema';

export interface ProvisionedUserRecord {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly isActive: boolean;
  readonly mustRotatePassword: boolean;
  readonly failedLoginAttempts: number;
  readonly lockedUntil: string | null;
  readonly roles: readonly string[];
  readonly assignments: readonly RoleAssignmentSummary[];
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
  mustRotatePassword: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  roleAssignments: {
    select: {
      scopeType: true,
      scopeId: true,
      role: { select: { code: true, displayName: true, isWebOnly: true } },
    },
  },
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
  mustRotatePassword: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  roleAssignments: Array<{
    scopeType: string;
    scopeId: string;
    role: { code: string; displayName: string; isWebOnly: boolean };
  }>;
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
    mustRotatePassword: row.mustRotatePassword,
    failedLoginAttempts: row.failedLoginAttempts,
    lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
    roles: [...new Set(row.roleAssignments.map((r) => r.role.code))],
    assignments: row.roleAssignments.map((r) => ({
      roleCode: r.role.code,
      displayName: r.role.displayName,
      scopeType: r.scopeType,
      scopeId: r.scopeId,
      isWebOnly: r.role.isWebOnly,
    })),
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
    await acquireSortedAdvisoryXactLocks(tx, [`user:code:${normalizedCode}`]);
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
    await acquireSortedAdvisoryXactLocks(tx, [classLifecycleLockKey(input.classId)]);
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
