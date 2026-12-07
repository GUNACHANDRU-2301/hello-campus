import type { Prisma } from '@prisma/client';

import type { RoleAssignmentSummary, UserWithPasswordRecord } from './auth.types';

export const userWithRolesInclude = {
  roleAssignments: {
    include: {
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  },
  studentProfile: {
    select: {
      rollNumber: true,
      dateOfBirth: true,
      department: { select: { name: true } },
      classSection: { select: { name: true } },
    },
  },
  facultyProfile: {
    select: {
      staffId: true,
      departments: {
        orderBy: { isPrimary: 'desc' },
        select: { department: { select: { name: true } } },
      },
    },
  },
} satisfies Prisma.UserInclude;

export type DbUserWithRoles = Prisma.UserGetPayload<{ include: typeof userWithRolesInclude }>;

/** Maps a Prisma User row with role/profile relations into the internal auth record. */
export function mapUserRecord(row: DbUserWithRoles): UserWithPasswordRecord {
  const roleSet = new Set<string>();
  const permSet = new Set<string>();
  const assignments: RoleAssignmentSummary[] = [];

  for (const item of row.roleAssignments) {
    roleSet.add(item.role.code);
    assignments.push({
      roleCode: item.role.code,
      displayName: item.role.displayName,
      scopeType: item.scopeType,
      scopeId: item.scopeId,
      isWebOnly: item.role.isWebOnly,
    });
    for (const rp of item.role.permissions) {
      permSet.add(rp.permission.code);
    }
  }

  const department =
    row.studentProfile?.department.name ??
    row.facultyProfile?.departments[0]?.department.name ??
    undefined;
  const classOrSection = row.studentProfile?.classSection.name ?? undefined;
  const rollOrStaffId = row.studentProfile?.rollNumber ?? row.facultyProfile?.staffId ?? undefined;

  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    ...(department ? { department } : {}),
    ...(classOrSection ? { classOrSection } : {}),
    ...(rollOrStaffId ? { rollOrStaffId } : {}),
    passwordHash: row.passwordHash,
    isActive: row.isActive,
    tokenVersion: row.tokenVersion,
    mustRotatePassword: row.mustRotatePassword,
    failedLoginAttempts: row.failedLoginAttempts,
    lockedUntil: row.lockedUntil,
    studentDateOfBirth: row.studentProfile?.dateOfBirth ?? null,
    roles: [...roleSet],
    permissions: [...permSet],
    assignments,
  };
}
