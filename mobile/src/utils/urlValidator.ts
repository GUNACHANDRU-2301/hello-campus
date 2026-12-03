export interface ParsedSafeHttpsUrl {
  readonly href: string;
  readonly hostname: string;
}

/**
 * Parses and validates an external registration/resource URL, strictly permitting `https:` only.
 * Rejects `http:`, `javascript:`, `file:`, `data:`, embedded credentials, whitespace, and malformed URLs.
 */
export function parseSafeHttpsUrl(raw: string | null | undefined): ParsedSafeHttpsUrl | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || parsed.username || parsed.password) return null;
    return {
      href: parsed.toString(),
      hostname: parsed.hostname,
    };
  } catch {
    return null;
  }
}

/** Returns true only when `raw` is a valid credential-free `https://` URL. */
export function isSafeHttpsUrl(raw: string | null | undefined): boolean {
  return parseSafeHttpsUrl(raw) !== null;
}

/**
 * Validates an optional registration link field; returns `null` when valid/empty,
 * or a clear user-facing error message when invalid.
 */
export function validateOptionalHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!parseSafeHttpsUrl(trimmed)) {
    return 'Enter a valid https:// URL (http, javascript, file, and data links are blocked).';
  }
  return null;
}

/** True when a registration deadline ISO timestamp exists and is in the past. */
export function isDeadlinePassed(
  deadlineIso: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!deadlineIso) return false;
  const parsed = Date.parse(deadlineIso);
  if (Number.isNaN(parsed)) return false;
  return parsed <= now.getTime();
}
