import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'hello_campus.access_token';
const REFRESH_TOKEN_KEY = 'hello_campus.refresh_token';

export interface StoredTokenPair {
  readonly accessToken: string;
  readonly refreshToken: string;
}

/** Reads stored bearer access token from `expo-secure-store`. */
export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

/** Reads stored opaque refresh token from `expo-secure-store`. */
export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

/** Persists rotated access + refresh token pair strictly in `expo-secure-store`. */
export async function saveTokenPair(tokens: StoredTokenPair): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
}

/** Deletes stored auth tokens cleanly from `expo-secure-store`. */
export async function clearTokens(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY).catch(() => undefined),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY).catch(() => undefined),
  ]);
}
