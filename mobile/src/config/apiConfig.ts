export const COLD_START_NOTICE_DELAY_MS = 2500;
export const API_REQUEST_TIMEOUT_MS = 20000;
export const REFRESH_REQUEST_TIMEOUT_MS = 45000;

/**
 * Validates and normalizes `EXPO_PUBLIC_API_BASE_URL`.
 * Release builds (`isDev === false`) strictly require a credential-free `https://` URL.
 */
export function normalizeApiBaseUrl(raw: string | undefined, isDev: boolean): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;

  if (isDev) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  } else if (parsed.protocol !== 'https:') {
    return null;
  }

  return trimmed.replace(/\/+$/, '');
}

/** Reads `EXPO_PUBLIC_API_BASE_URL` without trailing slashes, or returns `null` when invalid/unset. */
export function getApiBaseUrl(): string | null {
  const devFlag = typeof __DEV__ === 'boolean' ? __DEV__ : false;
  return normalizeApiBaseUrl(process.env.EXPO_PUBLIC_API_BASE_URL, devFlag);
}
