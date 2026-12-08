import { z } from 'zod';

import { validatePasswordStrength } from '../auth/auth.policy';
import { type BulkImportErrorItem, hasCsvFormulaPrefix, parseCsvDob } from './users.csv';

export interface ParsedStudentCsvRow {
  readonly rowNumber: number;
  readonly email: string;
  readonly fullName: string;
  readonly rollNumber: string;
  readonly dateOfBirth: Date;
  readonly departmentCode: string;
  readonly classCode: string;
}

export interface ParsedFacultyCsvRow {
  readonly rowNumber: number;
  readonly email: string;
  readonly fullName: string;
  readonly staffId: string;
  readonly initials: string;
  readonly designation: string | null;
  readonly departmentCodes: readonly string[];
  readonly temporaryPassword: string | null;
}

const emailCheck = z.string().email().max(320);

export function readCsvRowCells(
  values: readonly string[],
  colMap: Map<string, number>,
  rowNumber: number
): { readonly record: Record<string, string>; readonly injectionError?: BulkImportErrorItem } {
  const record: Record<string, string> = {};
  for (const [key, idx] of colMap.entries()) {
    const raw = values[idx] ?? '';
    if (raw.trim() && hasCsvFormulaPrefix(raw)) {
      return {
        record,
        injectionError: {
          rowNumber,
          field: key,
          message: `Column "${key}" starts with disallowed spreadsheet formula prefix`,
        },
      };
    }
    record[key] = raw.trim();
  }
  return { record };
}

export function validateBaseRowFields(
  rowNumber: number,
  record: Record<string, string>
): { readonly email: string; readonly fullName: string } | BulkImportErrorItem {
  const email = (record.email ?? '').toLowerCase();
  const fullName = record.fullname ?? '';
  if (!emailCheck.safeParse(email).success) {
    return { rowNumber, field: 'email', message: 'Invalid email address' };
  }
  if (fullName.length < 2 || fullName.length > 160) {
    return { rowNumber, field: 'fullName', message: 'fullName must be 2-160 characters' };
  }
  return { email, fullName };
}

export function parseStudentRowFields(
  rowNumber: number,
  email: string,
  fullName: string,
  record: Record<string, string>
): ParsedStudentCsvRow | BulkImportErrorItem {
  const rollNumber = (record.rollnumber ?? '').toUpperCase();
  const dob = parseCsvDob(record.dateofbirth ?? '');
  const departmentCode = (record.departmentcode ?? '').toUpperCase();
  const classCode = (record.classcode ?? '').toUpperCase();
  if (rollNumber.length < 2 || rollNumber.length > 48) {
    return { rowNumber, field: 'rollNumber', message: 'rollNumber must be 2-48 chars' };
  }
  if (!dob) {
    return {
      rowNumber,
      field: 'dateOfBirth',
      message: 'dateOfBirth must be DDMMYYYY or YYYY-MM-DD',
    };
  }
  if (!departmentCode || !classCode) {
    return { rowNumber, field: 'classCode', message: 'departmentCode and classCode are required' };
  }
  return { rowNumber, email, fullName, rollNumber, dateOfBirth: dob, departmentCode, classCode };
}

export function parseFacultyRowFields(
  rowNumber: number,
  email: string,
  fullName: string,
  record: Record<string, string>
): ParsedFacultyCsvRow | BulkImportErrorItem {
  const staffId = (record.staffid ?? '').toUpperCase();
  const initials = (record.initials ?? '').toUpperCase();
  const designation = (record.designation ?? '').slice(0, 120) || null;
  const departmentCodes = [
    ...new Set(
      (record.departmentcodes ?? '')
        .split(/[;,]/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    ),
  ];
  const tempPw = record.temporarypassword ? record.temporarypassword : null;
  if (staffId.length < 2 || staffId.length > 48) {
    return { rowNumber, field: 'staffId', message: 'staffId must be 2-48 chars' };
  }
  if (!initials || initials.length > 16) {
    return { rowNumber, field: 'initials', message: 'initials must be 1-16 characters' };
  }
  if (departmentCodes.length === 0) {
    return {
      rowNumber,
      field: 'departmentCodes',
      message: 'At least one departmentCode is required',
    };
  }
  if (tempPw) {
    const pwErr = validatePasswordStrength(tempPw);
    if (pwErr) return { rowNumber, field: 'temporaryPassword', message: pwErr };
  }
  return {
    rowNumber,
    email,
    fullName,
    staffId,
    initials,
    designation,
    departmentCodes,
    temporaryPassword: tempPw,
  };
}
