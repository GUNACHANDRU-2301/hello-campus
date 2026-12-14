const TERMINAL_REFRESH_CODES = new Set([
  'UNAUTHORIZED',
  'FORBIDDEN',
  'INVALID_REFRESH_TOKEN',
  'REFRESH_TOKEN_EXPIRED',
  'REFRESH_TOKEN_REVOKED',
  'REFRESH_TOKEN_REUSE_DETECTED',
  'ACCOUNT_DISABLED',
]);

/**
 * Determines whether a `/auth/refresh` HTTP error proves credentials are dead/revoked
 * (clear SecureStore) versus transient server/proxy throttling/outage (preserve credentials).
 */
export function isTerminalRefreshHttpError(statusCode: number, code?: string): boolean {
  if (statusCode === 401 || statusCode === 403) {
    return true;
  }
  if (code && TERMINAL_REFRESH_CODES.has(code)) {
    return statusCode >= 400 && statusCode < 500;
  }
  return false;
}

/**
 * Only safe pre-execution HTTP `429` responses (rejected by rate limiter before DB rotation)
 * may be retried once after bounded `Retry-After` delay; never blindly retry `5xx` or timeouts.
 */
export function isSafeRetryableRefreshStatus(statusCode: number): boolean {
  return statusCode === 429;
}

/** Parses numeric seconds or HTTP-date `Retry-After` header into bounded milliseconds. */
export function parseRetryAfterMs(headerValue: string | null | undefined, maxMs = 3000): number {
  if (!headerValue) return 500;
  const trimmed = headerValue.trim();
  const asSeconds = Number(trimmed);
  if (Number.isFinite(asSeconds) && asSeconds >= 0) {
    return Math.min(Math.max(Math.round(asSeconds * 1000), 100), maxMs);
  }
  const asDateMs = Date.parse(trimmed);
  if (Number.isFinite(asDateMs)) {
    const delta = asDateMs - Date.now();
    if (delta <= 0) return 100;
    return Math.min(delta, maxMs);
  }
  return 500;
}
