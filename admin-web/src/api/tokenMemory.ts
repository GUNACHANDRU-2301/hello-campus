/**
 * Strictly in-memory token store for Admin Web.
 * Access tokens and refresh tokens are never persisted in localStorage or sessionStorage
 * to eliminate persistent XSS token exfiltration risk.
 */
let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;

export function setMemoryTokens(
  accessToken: string,
  refreshToken: string,
): void {
  memoryAccessToken = accessToken;
  memoryRefreshToken = refreshToken;
}

export function getMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

export function getMemoryRefreshToken(): string | null {
  return memoryRefreshToken;
}

export function clearMemoryTokens(): void {
  memoryAccessToken = null;
  memoryRefreshToken = null;
}
