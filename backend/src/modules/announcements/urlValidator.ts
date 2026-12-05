import { ValidationError } from '../../errors/AppError';

const MAX_URL_LENGTH = 512;

function hasWhitespaceOrControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * Validates optional external event registration URLs strictly:
 * only valid `https://` URLs with non-empty hostnames and no embedded credentials are accepted.
 */
export function validateHttpsRegistrationUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError('Registration URL cannot be blank');
  }
  if (trimmed.length > MAX_URL_LENGTH) {
    throw new ValidationError(`Registration URL cannot exceed ${MAX_URL_LENGTH} characters`);
  }
  if (hasWhitespaceOrControlChar(trimmed)) {
    throw new ValidationError('Registration URL contains invalid whitespace or control characters');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ValidationError('Registration URL must be a valid https:// URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new ValidationError('Only https:// registration links are allowed');
  }
  if (parsed.username || parsed.password) {
    throw new ValidationError('Registration URL must not contain embedded credentials');
  }
  if (!parsed.hostname || parsed.hostname.startsWith('.') || parsed.hostname.endsWith('.')) {
    throw new ValidationError('Registration URL must contain a valid hostname');
  }
  return parsed.toString();
}
