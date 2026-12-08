import { ValidationError } from '../../errors/AppError';
import {
  type BulkAccountType,
  type BulkImportErrorItem,
  FACULTY_CSV_HEADERS,
  type ParsedRawCsv,
  STUDENT_CSV_HEADERS,
} from './users.csv';
import {
  type ParsedFacultyCsvRow,
  type ParsedStudentCsvRow,
  parseFacultyRowFields,
  parseStudentRowFields,
  readCsvRowCells,
  validateBaseRowFields,
} from './users.csvRowChecks';

export type { ParsedFacultyCsvRow, ParsedStudentCsvRow };

function indexHeaders(
  headers: readonly string[],
  required: readonly string[],
  optional: readonly string[] = []
): Map<string, number> {
  const map = new Map<string, number>();
  headers.forEach((h, idx) => {
    const key = h.trim().toLowerCase();
    if (key && !map.has(key)) map.set(key, idx);
  });
  const missing = required.filter((col) => !map.has(col.toLowerCase()));
  if (missing.length > 0) {
    throw new ValidationError(`Missing required CSV columns: ${missing.join(', ')}`);
  }
  const allowed = new Set([...required, ...optional].map((c) => c.toLowerCase()));
  const extra = [...map.keys()].filter((k) => !allowed.has(k));
  if (extra.length > 0) {
    throw new ValidationError(`Unexpected CSV columns: ${extra.join(', ')}`);
  }
  return map;
}

function trackIntraFileDuplicates(
  rowNumber: number,
  email: string,
  code: string,
  seenEmails: Map<string, number>,
  seenCodes: Map<string, number>,
  errors: BulkImportErrorItem[]
): boolean {
  let ok = true;
  if (seenEmails.has(email)) {
    errors.push({
      rowNumber,
      field: 'email',
      identifier: email,
      message: `Duplicate email in CSV (first seen at row ${seenEmails.get(email)})`,
    });
    ok = false;
  } else {
    seenEmails.set(email, rowNumber);
  }
  if (seenCodes.has(code)) {
    errors.push({
      rowNumber,
      field: 'identifier',
      identifier: code,
      message: `Duplicate register/staff ID "${code}" in CSV (first seen at row ${seenCodes.get(code)})`,
    });
    ok = false;
  } else {
    seenCodes.set(code, rowNumber);
  }
  return ok;
}

/** Validates parsed CSV records for STUDENT or FACULTY bulk imports before DB resolution. */
export function validateParsedCsv(
  raw: ParsedRawCsv,
  accountType: BulkAccountType
): {
  readonly studentRows: readonly ParsedStudentCsvRow[];
  readonly facultyRows: readonly ParsedFacultyCsvRow[];
  readonly errors: readonly BulkImportErrorItem[];
} {
  const required =
    accountType === 'STUDENT'
      ? STUDENT_CSV_HEADERS
      : FACULTY_CSV_HEADERS.filter((h) => h !== 'designation' && h !== 'temporaryPassword');
  const optional =
    accountType === 'STUDENT' ? ([] as const) : (['designation', 'temporaryPassword'] as const);
  const colMap = indexHeaders(raw.headers, required, optional);

  const errors: BulkImportErrorItem[] = [];
  const seenEmails = new Map<string, number>();
  const seenCodes = new Map<string, number>();
  const studentRows: ParsedStudentCsvRow[] = [];
  const facultyRows: ParsedFacultyCsvRow[] = [];

  for (const row of raw.rows) {
    if (row.values.length > raw.headers.length) {
      errors.push({ rowNumber: row.rowNumber, message: 'Row has more columns than the header' });
      continue;
    }
    const { record, injectionError } = readCsvRowCells(row.values, colMap, row.rowNumber);
    if (injectionError) {
      errors.push(injectionError);
      continue;
    }
    const base = validateBaseRowFields(row.rowNumber, record);
    if ('message' in base) {
      errors.push(base);
      continue;
    }
    if (accountType === 'STUDENT') {
      const parsed = parseStudentRowFields(row.rowNumber, base.email, base.fullName, record);
      if ('message' in parsed) {
        errors.push(parsed);
        continue;
      }
      if (
        trackIntraFileDuplicates(
          row.rowNumber,
          base.email,
          parsed.rollNumber,
          seenEmails,
          seenCodes,
          errors
        )
      ) {
        studentRows.push(parsed);
      }
    } else {
      const parsed = parseFacultyRowFields(row.rowNumber, base.email, base.fullName, record);
      if ('message' in parsed) {
        errors.push(parsed);
        continue;
      }
      if (
        trackIntraFileDuplicates(
          row.rowNumber,
          base.email,
          parsed.staffId,
          seenEmails,
          seenCodes,
          errors
        )
      ) {
        facultyRows.push(parsed);
      }
    }
  }

  return { studentRows, facultyRows, errors };
}
