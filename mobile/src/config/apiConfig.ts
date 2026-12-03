export const COLD_START_NOTICE_DELAY_MS = 2500;
export const API_REQUEST_TIMEOUT_MS = 20000;

/** Reads `EXPO_PUBLIC_API_BASE_URL` without trailing slashes, or returns `null` when unconfigured. */
export function getApiBaseUrl(): string | null {
  const raw = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, '');
}
