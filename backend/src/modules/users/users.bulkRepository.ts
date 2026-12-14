import { Prisma, type PrismaClient } from '@prisma/client';

import { ConflictError, NotFoundError } from '../../errors/AppError';
import { acquireSortedAdvisoryXactLocks, classLifecycleLockKey } from '../../lib/pgAdvisoryLock';
import type { BulkAccountType } from './users.csv';

export interface BulkImportLookups {
  readonly roleId: string;
  readonly departments: readonly { readonly id: string; readonly code: string }[];
  readonly classes: readonly {
    readonly id: string;
    readonly departmentId: string;
    readonly code: string;
  }[];
  readonly existingEmails: ReadonlySet<string>;
  readonly existingCodes: ReadonlySet<string>;
}

export interface BulkStudentCommitItem {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly passwordHash: string;
  readonly rollNumber: string;
  readonly dateOfBirth: Date;
  readonly departmentId: string;
  readonly classId: string;
}

export interface BulkFacultyCommitItem {
  readonly userId: string;
  readonly facultyId: string;
  readonly email: string;
  readonly fullName: string;
  readonly passwordHash: string;
  readonly staffId: string;
  readonly initials: string;
  readonly designation: string | null;
  readonly departmentIds: readonly string[];
}

export interface BulkUsersRepository {
  loadImportLookups(params: {
    readonly accountType: BulkAccountType;
    readonly emails: readonly string[];
    readonly codes: readonly string[];
  }): Promise<BulkImportLookups>;
  bulkCommitUsers(params: {
    readonly actorUserId: string;
    readonly roleId: string;
    readonly accountType: BulkAccountType;
    readonly students: readonly BulkStudentCommitItem[];
    readonly faculty: readonly BulkFacultyCommitItem[];
    readonly requestId?: string;
  }): Promise<{ readonly importedCount: number }>;
}

async function queryExistingIdentifiers(
  db: PrismaClient | Prisma.TransactionClient,
  emails: readonly string[],
  codes: readonly string[]
): Promise<{ readonly existingEmails: Set<string>; readonly existingCodes: Set<string> }> {
  const lowerEmails = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const lowerCodes = [...new Set(codes.map((c) => c.trim().toLowerCase()).filter(Boolean))];
  const [userRows, studentRows, facultyRows] = await Promise.all([
    lowerEmails.length > 0
      ? db.$queryRaw<Array<{ email: string }>>`
          SELECT LOWER(email) AS email FROM users WHERE LOWER(email) IN (${Prisma.join(lowerEmails)})
        `
      : Promise.resolve([]),
    lowerCodes.length > 0
      ? db.$queryRaw<Array<{ code: string }>>`
          SELECT LOWER(roll_number) AS code FROM students WHERE LOWER(roll_number) IN (${Prisma.join(lowerCodes)})
        `
      : Promise.resolve([]),
    lowerCodes.length > 0
      ? db.$queryRaw<Array<{ code: string }>>`
          SELECT LOWER(staff_id) AS code FROM faculty WHERE LOWER(staff_id) IN (${Prisma.join(lowerCodes)})
        `
      : Promise.resolve([]),
  ]);
  return {
    existingEmails: new Set(userRows.map((r) => r.email)),
    existingCodes: new Set([...studentRows.map((r) => r.code), ...facultyRows.map((r) => r.code)]),
  };
}

/** Prisma repository executing batched lookups and single-transaction createMany bulk imports. */
export function createBulkUsersRepository(prisma: PrismaClient): BulkUsersRepository {
  return {
    async loadImportLookups(params) {
      const [role, departments, classes, existing] = await Promise.all([
        prisma.role.findUnique({ where: { code: params.accountType }, select: { id: true } }),
        prisma.department.findMany({ select: { id: true, code: true } }),
        params.accountType === 'STUDENT'
          ? prisma.classSection.findMany({ select: { id: true, departmentId: true, code: true } })
          : Promise.resolve([]),
        queryExistingIdentifiers(prisma, params.emails, params.codes),
      ]);
      if (!role) throw new NotFoundError(`Role ${params.accountType} is not configured`);
      return {
        roleId: role.id,
        departments,
        classes,
        existingEmails: existing.existingEmails,
        existingCodes: existing.existingCodes,
      };
    },

    async bulkCommitUsers(params) {
      const allEmails =
        params.accountType === 'STUDENT'
          ? params.students.map((s) => s.email)
          : params.faculty.map((f) => f.email);
      const allCodes =
        params.accountType === 'STUDENT'
          ? params.students.map((s) => s.rollNumber)
          : params.faculty.map((f) => f.staffId);

      await prisma.$transaction(async (tx) => {
        if (params.accountType === 'STUDENT' && params.students.length > 0) {
          const uniqueClassIds = [...new Set(params.students.map((s) => s.classId))];
          await acquireSortedAdvisoryXactLocks(
            tx,
            uniqueClassIds.map((classId) => classLifecycleLockKey(classId))
          );
          const classCount = await tx.classSection.count({
            where: { id: { in: uniqueClassIds } },
          });
          if (classCount !== uniqueClassIds.length) {
            throw new NotFoundError('One or more target classes no longer exist');
          }
        }
        const dup = await queryExistingIdentifiers(tx, allEmails, allCodes);
        if (dup.existingEmails.size > 0 || dup.existingCodes.size > 0) {
          throw new ConflictError(
            'One or more emails, register numbers, or staff IDs were created concurrently. Re-run preview.'
          );
        }

        if (params.accountType === 'STUDENT') {
          await tx.user.createMany({
            data: params.students.map((s) => ({
              id: s.userId,
              email: s.email,
              fullName: s.fullName,
              passwordHash: s.passwordHash,
              mustRotatePassword: true,
            })),
          });
          await tx.userRoleAssignment.createMany({
            data: params.students.map((s) => ({
              userId: s.userId,
              roleId: params.roleId,
              scopeType: 'CLASS',
              scopeId: s.classId,
              assignedByUserId: params.actorUserId,
            })),
          });
          await tx.studentProfile.createMany({
            data: params.students.map((s) => ({
              userId: s.userId,
              rollNumber: s.rollNumber,
              dateOfBirth: s.dateOfBirth,
              departmentId: s.departmentId,
              classId: s.classId,
            })),
          });
        } else {
          await tx.user.createMany({
            data: params.faculty.map((f) => ({
              id: f.userId,
              email: f.email,
              fullName: f.fullName,
              passwordHash: f.passwordHash,
              mustRotatePassword: true,
            })),
          });
          await tx.userRoleAssignment.createMany({
            data: params.faculty.map((f) => ({
              userId: f.userId,
              roleId: params.roleId,
              scopeType: 'CAMPUS',
              scopeId: '',
              assignedByUserId: params.actorUserId,
            })),
          });
          await tx.facultyProfile.createMany({
            data: params.faculty.map((f) => ({
              id: f.facultyId,
              userId: f.userId,
              staffId: f.staffId,
              initials: f.initials,
              designation: f.designation,
            })),
          });
          const deptLinks = params.faculty.flatMap((f) =>
            f.departmentIds.map((departmentId, idx) => ({
              facultyId: f.facultyId,
              departmentId,
              isPrimary: idx === 0,
            }))
          );
          if (deptLinks.length > 0) {
            await tx.facultyDepartment.createMany({ data: deptLinks });
          }
        }

        const count =
          params.accountType === 'STUDENT' ? params.students.length : params.faculty.length;
        await tx.authAuditLog.create({
          data: {
            actorUserId: params.actorUserId,
            action: 'USER_BULK_IMPORTED',
            targetType: 'UserBulkImport',
            targetId: params.accountType,
            requestId: params.requestId ?? null,
            metadata: { accountType: params.accountType, importedCount: count },
          },
        });
      });

      const importedCount =
        params.accountType === 'STUDENT' ? params.students.length : params.faculty.length;
      return { importedCount };
    },
  };
}
