import { ValidationError } from '../../errors/AppError';

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_DURATION_MS = 15 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_STRENGTH_MESSAGE =
  'Password must be at least 8 characters and include uppercase, lowercase, and a number';

/** Parses a strict YYYY-MM-DD date string into a UTC midnight Date, or null if invalid. */
export function parseIsoDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1940 || year > 2025) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return dt;
}

/** Formats a UTC Date as DDMMYYYY (initial student password derivation format). */
export function formatDobDdmmyyyy(dob: Date): string {
  const day = String(dob.getUTCDate()).padStart(2, '0');
  const month = String(dob.getUTCMonth() + 1).padStart(2, '0');
  const year = String(dob.getUTCFullYear());
  return `${day}${month}${year}`;
}

/** Formats a UTC Date as YYYYMMDD for DOB-pattern password rejection checks. */
export function formatDobYyyymmdd(dob: Date): string {
  const day = String(dob.getUTCDate()).padStart(2, '0');
  const month = String(dob.getUTCMonth() + 1).padStart(2, '0');
  const year = String(dob.getUTCFullYear());
  return `${year}${month}${day}`;
}

/** Validates baseline password length and character complexity rules. */
export function validatePasswordStrength(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 256) {
    return PASSWORD_STRENGTH_MESSAGE;
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return PASSWORD_STRENGTH_MESSAGE;
  }
  return null;
}

/** Enforces password rotation policy: must differ from current, meet strength, and not equal DOB. */
export function assertNewPasswordAllowed(opts: {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly studentDateOfBirth?: Date | null;
}): void {
  if (opts.currentPassword === opts.newPassword) {
    throw new ValidationError('New password must differ from current password');
  }
  if (opts.studentDateOfBirth) {
    const ddmmyyyy = formatDobDdmmyyyy(opts.studentDateOfBirth);
    const yyyymmdd = formatDobYyyymmdd(opts.studentDateOfBirth);
    const digitsOnly = opts.newPassword.replace(/\D/g, '');
    if (
      opts.newPassword.trim() === ddmmyyyy ||
      opts.newPassword.trim() === yyyymmdd ||
      (digitsOnly.length === 8 && (digitsOnly === ddmmyyyy || digitsOnly === yyyymmdd))
    ) {
      throw new ValidationError('New password must not match your date of birth');
    }
  }
  const strengthError = validatePasswordStrength(opts.newPassword);
  if (strengthError) {
    throw new ValidationError(strengthError);
  }
}

/** Resolves single-field login identifier (`identifier` or legacy `email` alias) safely. */
export function normalizeLoginIdentifier(input: {
  readonly identifier?: string;
  readonly email?: string;
}): { readonly normalized: string; readonly isEmail: boolean } {
  const normalized = (input.identifier ?? input.email ?? '').trim().toLowerCase();
  return { normalized, isEmail: normalized.includes('@') };
}
