import { ConflictError, ValidationError } from '../../errors/AppError';
import { generateUuid, hashPassword } from '../../lib/crypto';
import { formatDobDdmmyyyy } from '../auth/auth.policy';
import type { AuthenticatedUser } from '../auth/auth.types';
import type {
  BulkFacultyCommitItem,
  BulkStudentCommitItem,
  BulkUsersRepository,
} from './users.bulkRepository';
import {
  type BulkAccountType,
  type BulkImportErrorItem,
  generateTemporaryPassword,
} from './users.csv';
import { type BulkImportPreviewRow, resolveImportBatch } from './users.importResolve';

export type { BulkImportPreviewRow };

export interface BulkImportPreviewResponse {
  readonly dryRun: true;
  readonly accountType: BulkAccountType;
  readonly totalRows: number;
  readonly validCount: number;
  readonly errorCount: number;
  readonly errors: readonly BulkImportErrorItem[];
  readonly previewRows: readonly BulkImportPreviewRow[];
}

export interface GeneratedFacultyCredential {
  readonly rowNumber: number;
  readonly email: string;
  readonly staffId: string;
  readonly fullName: string;
  readonly temporaryPassword: string;
}

export interface BulkImportCommitResponse {
  readonly committed: true;
  readonly accountType: BulkAccountType;
  readonly importedCount: number;
  readonly skippedCount: 0;
  readonly generatedPasswords: readonly GeneratedFacultyCredential[];
}

async function mapInChunks<T, R>(
  items: readonly T[],
  size: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    const chunk = items.slice(i, i + size);
    out.push(...(await Promise.all(chunk.map(fn))));
  }
  return out;
}

/** Validates uploaded CSV and returns a dry-run preview with per-row errors (no DB writes). */
export async function previewUsersBulkImport(
  bulkRepo: BulkUsersRepository,
  actor: AuthenticatedUser,
  accountType: BulkAccountType,
  buffer: Buffer
): Promise<BulkImportPreviewResponse> {
  const batch = await resolveImportBatch(bulkRepo, actor, accountType, buffer);
  return {
    dryRun: true,
    accountType,
    totalRows: batch.totalRows,
    validCount: batch.previewRows.length,
    errorCount: batch.errors.length,
    errors: batch.errors,
    previewRows: batch.previewRows.slice(0, 50),
  };
}

/** Validates uploaded CSV, hashes initial passwords, and commits all users in one transaction. */
export async function commitUsersBulkImport(
  bulkRepo: BulkUsersRepository,
  actor: AuthenticatedUser,
  accountType: BulkAccountType,
  buffer: Buffer,
  requestId?: string
): Promise<BulkImportCommitResponse> {
  const batch = await resolveImportBatch(bulkRepo, actor, accountType, buffer);
  if (batch.errors.length > 0 || batch.previewRows.length === 0) {
    const details = batch.errors.map((e) => ({
      field: e.field ? `row:${e.rowNumber}:${e.field}` : `row:${e.rowNumber}`,
      message: `Row ${e.rowNumber}: ${e.message}`,
    }));
    const onlyConflicts =
      batch.errors.length > 0 && batch.errors.every((e) => e.message.includes('already exists'));
    if (onlyConflicts) {
      throw new ConflictError('CSV contains duplicate accounts that already exist', details);
    }
    throw new ValidationError('CSV validation failed; fix all errors before committing', details);
  }

  const students: BulkStudentCommitItem[] = await mapInChunks(batch.students, 8, async (s) => ({
    userId: generateUuid(),
    email: s.email,
    fullName: s.fullName,
    passwordHash: await hashPassword(formatDobDdmmyyyy(s.dateOfBirth)),
    rollNumber: s.rollNumber,
    dateOfBirth: s.dateOfBirth,
    departmentId: s.departmentId,
    classId: s.classId,
  }));

  const generatedPasswords: GeneratedFacultyCredential[] = [];
  const faculty: BulkFacultyCommitItem[] = await mapInChunks(batch.faculty, 8, async (f) => {
    const plain = f.temporaryPassword ?? generateTemporaryPassword();
    if (!f.temporaryPassword) {
      generatedPasswords.push({
        rowNumber: f.rowNumber,
        email: f.email,
        staffId: f.staffId,
        fullName: f.fullName,
        temporaryPassword: plain,
      });
    }
    return {
      userId: generateUuid(),
      facultyId: generateUuid(),
      email: f.email,
      fullName: f.fullName,
      passwordHash: await hashPassword(plain),
      staffId: f.staffId,
      initials: f.initials,
      designation: f.designation,
      departmentIds: f.departmentIds,
    };
  });

  generatedPasswords.sort((a, b) => a.rowNumber - b.rowNumber);
  const { importedCount } = await bulkRepo.bulkCommitUsers({
    actorUserId: actor.id,
    roleId: batch.roleId,
    accountType,
    students,
    faculty,
    requestId,
  });

  return {
    committed: true,
    accountType,
    importedCount,
    skippedCount: 0,
    generatedPasswords,
  };
}
