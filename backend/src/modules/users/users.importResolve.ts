import { ForbiddenError } from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { BulkUsersRepository } from './users.bulkRepository';
import { type BulkAccountType, type BulkImportErrorItem, parseCsvRecords } from './users.csv';
import {
  type ParsedFacultyCsvRow,
  type ParsedStudentCsvRow,
  validateParsedCsv,
} from './users.csvValidate';

export interface BulkImportPreviewRow {
  readonly rowNumber: number;
  readonly email: string;
  readonly fullName: string;
  readonly identifier: string;
  readonly departmentSummary: string;
  readonly classCode?: string;
}

export interface ResolvedBulkBatch {
  readonly totalRows: number;
  readonly roleId: string;
  readonly errors: readonly BulkImportErrorItem[];
  readonly students: readonly (ParsedStudentCsvRow & {
    readonly departmentId: string;
    readonly classId: string;
  })[];
  readonly faculty: readonly (ParsedFacultyCsvRow & {
    readonly departmentIds: readonly string[];
  })[];
  readonly previewRows: readonly BulkImportPreviewRow[];
}

function dbDupError(
  rowNumber: number,
  email: string,
  code: string,
  codeField: 'rollNumber' | 'staffId',
  existingEmails: ReadonlySet<string>,
  existingCodes: ReadonlySet<string>
): BulkImportErrorItem | null {
  if (existingEmails.has(email.toLowerCase())) {
    return {
      rowNumber,
      field: 'email',
      identifier: email,
      message: `Email "${email}" already exists`,
    };
  }
  if (existingCodes.has(code.toLowerCase())) {
    return {
      rowNumber,
      field: codeField,
      identifier: code,
      message: `Register/staff ID "${code}" already exists`,
    };
  }
  return null;
}

/** Parses CSV bytes, enforces HOD department boundaries, and resolves DB IDs/conflicts in batches. */
export async function resolveImportBatch(
  bulkRepo: BulkUsersRepository,
  actor: AuthenticatedUser,
  accountType: BulkAccountType,
  buffer: Buffer
): Promise<ResolvedBulkBatch> {
  const raw = parseCsvRecords(buffer);
  const parsed = validateParsedCsv(raw, accountType);
  const emails =
    accountType === 'STUDENT'
      ? parsed.studentRows.map((s) => s.email)
      : parsed.facultyRows.map((f) => f.email);
  const codes =
    accountType === 'STUDENT'
      ? parsed.studentRows.map((s) => s.rollNumber)
      : parsed.facultyRows.map((f) => f.staffId);

  const lookups = await bulkRepo.loadImportLookups({ accountType, emails, codes });
  const deptByCode = new Map(lookups.departments.map((d) => [d.code.toUpperCase(), d]));
  const classByDeptAndCode = new Map(
    lookups.classes.map((c) => [`${c.departmentId}:${c.code.toUpperCase()}`, c])
  );
  const hodDeptIds = isCampusAdmin(actor) ? null : getHodDepartmentIds(actor);

  const errors: BulkImportErrorItem[] = [...parsed.errors];
  const students: Array<ParsedStudentCsvRow & { departmentId: string; classId: string }> = [];
  const faculty: Array<ParsedFacultyCsvRow & { departmentIds: readonly string[] }> = [];
  const previewRows: BulkImportPreviewRow[] = [];

  for (const row of parsed.studentRows) {
    const dept = deptByCode.get(row.departmentCode);
    if (!dept) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'departmentCode',
        message: `Department "${row.departmentCode}" not found`,
      });
      continue;
    }
    if (hodDeptIds && !hodDeptIds.includes(dept.id)) {
      throw new ForbiddenError('Access is restricted to your own department');
    }
    const cls = classByDeptAndCode.get(`${dept.id}:${row.classCode}`);
    if (!cls) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'classCode',
        message: `Class "${row.classCode}" not found in department "${row.departmentCode}"`,
      });
      continue;
    }
    const dup = dbDupError(
      row.rowNumber,
      row.email,
      row.rollNumber,
      'rollNumber',
      lookups.existingEmails,
      lookups.existingCodes
    );
    if (dup) {
      errors.push(dup);
      continue;
    }
    students.push({ ...row, departmentId: dept.id, classId: cls.id });
    previewRows.push({
      rowNumber: row.rowNumber,
      email: row.email,
      fullName: row.fullName,
      identifier: row.rollNumber,
      departmentSummary: row.departmentCode,
      classCode: row.classCode,
    });
  }

  for (const row of parsed.facultyRows) {
    const deptIds: string[] = [];
    let missingDept: string | null = null;
    for (const code of row.departmentCodes) {
      const dept = deptByCode.get(code);
      if (!dept) {
        missingDept = code;
        break;
      }
      if (hodDeptIds && !hodDeptIds.includes(dept.id)) {
        throw new ForbiddenError('Access is restricted to your own department');
      }
      deptIds.push(dept.id);
    }
    if (missingDept) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'departmentCodes',
        message: `Department "${missingDept}" not found`,
      });
      continue;
    }
    const dup = dbDupError(
      row.rowNumber,
      row.email,
      row.staffId,
      'staffId',
      lookups.existingEmails,
      lookups.existingCodes
    );
    if (dup) {
      errors.push(dup);
      continue;
    }
    faculty.push({ ...row, departmentIds: deptIds });
    previewRows.push({
      rowNumber: row.rowNumber,
      email: row.email,
      fullName: row.fullName,
      identifier: row.staffId,
      departmentSummary: row.departmentCodes.join(', '),
    });
  }

  errors.sort((a, b) => a.rowNumber - b.rowNumber);
  return {
    totalRows: raw.rows.length,
    roleId: lookups.roleId,
    errors,
    students,
    faculty,
    previewRows,
  };
}
