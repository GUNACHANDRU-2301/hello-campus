import crypto from 'node:crypto';

import { ValidationError } from '../../errors/AppError';
import { parseIsoDateOnly, validatePasswordStrength } from '../auth/auth.policy';

export const MAX_CSV_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_CSV_IMPORT_ROWS = 1000;

export type BulkAccountType = 'STUDENT' | 'FACULTY';

export const STUDENT_CSV_HEADERS = [
  'email',
  'fullName',
  'rollNumber',
  'dateOfBirth',
  'departmentCode',
  'classCode',
] as const;

export const FACULTY_CSV_HEADERS = [
  'email',
  'fullName',
  'staffId',
  'initials',
  'designation',
  'departmentCodes',
  'temporaryPassword',
] as const;

export interface BulkImportErrorItem {
  readonly rowNumber: number;
  readonly field?: string;
  readonly identifier?: string;
  readonly message: string;
}

export interface ParsedRawCsv {
  readonly headers: readonly string[];
  readonly rows: readonly {
    readonly rowNumber: number;
    readonly values: readonly string[];
  }[];
}

const FORMULA_PREFIX_RE = /^\s*[=+\-@\t\r]/;
const DDMMYYYY_RE = /^(\d{2})(\d{2})(\d{4})$/;

/** Detects spreadsheet formula-injection prefixes in CSV cells. */
export function hasCsvFormulaPrefix(value: string): boolean {
  return FORMULA_PREFIX_RE.test(value);
}

/** Neutralizes formula-injection prefixes and applies RFC-4180 quoting for CSV exports. */
export function sanitizeCsvCell(value: string): string {
  const safe = FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Builds downloadable CSV templates aligned with server import headers. */
export function buildCsvTemplate(accountType: BulkAccountType): string {
  const rows: readonly (readonly string[])[] =
    accountType === 'STUDENT'
      ? [
          STUDENT_CSV_HEADERS,
          ['student.demo@campus.edu', 'Aarav Kumar', '26CS101', '14052004', 'CS', 'CS-A'],
        ]
      : [
          FACULTY_CSV_HEADERS,
          [
            'faculty.demo@campus.edu',
            'Dr. Meera Nair',
            'FAC101',
            'MN',
            'Assistant Professor',
            'CS',
            '',
          ],
        ];
  return `${rows.map((r) => r.map(sanitizeCsvCell).join(',')).join('\r\n')}\r\n`;
}

/** Parses either DDMMYYYY or ISO YYYY-MM-DD into a strict UTC midnight Date. */
export function parseCsvDob(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('-')) return parseIsoDateOnly(trimmed);
  const match = DDMMYYYY_RE.exec(trimmed);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1940 || year > 2025) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return dt;
}

/** Generates a random 12-character temporary password satisfying password strength policy. */
export function generateTemporaryPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = `${upper}${lower}${digits}${symbols}`;
  const pick = (pool: string) => pool[crypto.randomInt(pool.length)]!;
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < 12) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  const candidate = chars.join('');
  if (validatePasswordStrength(candidate)) {
    throw new Error('Generated password failed strength policy check');
  }
  return candidate;
}

function splitCsvLines(text: string): readonly string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (cell.length > 0) {
        throw new ValidationError('Malformed CSV: unexpected quote inside unquoted field');
      }
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      records.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      records.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    throw new ValidationError('Malformed CSV: unclosed quoted field');
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }
  return records;
}

/** Parses raw uploaded CSV bytes into normalized headers and bounded data rows. */
export function parseCsvRecords(buffer: Buffer): ParsedRawCsv {
  if (buffer.length === 0) {
    throw new ValidationError('Uploaded CSV file is empty');
  }
  if (buffer.length > MAX_CSV_IMPORT_BYTES) {
    throw new ValidationError(`CSV file exceeds ${MAX_CSV_IMPORT_BYTES / (1024 * 1024)} MB limit`);
  }
  if (buffer.includes(0)) {
    throw new ValidationError('Invalid CSV file: binary content detected');
  }

  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const records = splitCsvLines(text);
  const headerRaw = records[0];
  if (!headerRaw || headerRaw.every((h) => !h.trim())) {
    throw new ValidationError('CSV file is missing a header row');
  }

  const headers = headerRaw.map((h) => h.trim());
  const rows: Array<{ rowNumber: number; values: string[] }> = [];
  for (let i = 1; i < records.length; i += 1) {
    const values = records[i]!;
    if (values.every((v) => !v.trim())) continue;
    rows.push({ rowNumber: i + 1, values });
    if (rows.length > MAX_CSV_IMPORT_ROWS) {
      throw new ValidationError(`CSV import is limited to ${MAX_CSV_IMPORT_ROWS} rows per upload`);
    }
  }

  if (rows.length === 0) {
    throw new ValidationError('CSV file contains no data rows to import');
  }
  return { headers, rows };
}
