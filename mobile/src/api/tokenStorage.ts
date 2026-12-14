import * as SecureStore from 'expo-secure-store';

import type { AuthSession, UserRole } from '../repositories/types';

type SessionUser = AuthSession['user'];

const ACCESS_TOKEN_KEY = 'hello_campus.access_token';
const REFRESH_TOKEN_KEY = 'hello_campus.refresh_token';
const SESSION_USER_KEY = 'hello_campus.session_user';
const VALID_ROLES = new Set<UserRole>(['student', 'faculty', 'admin']);

let tokenWriteChain: Promise<void> = Promise.resolve();

function enqueueTokenWrite(task: () => Promise<void>): Promise<void> {
  const next = tokenWriteChain.then(task, task);
  tokenWriteChain = next.catch(() => undefined);
  return next;
}

export interface StoredTokenPair {
  readonly accessToken: string;
  readonly refreshToken: string;
}

/** Reads stored bearer access token from `expo-secure-store`. */
export async function getAccessToken(): Promise<string | null> {
  await tokenWriteChain;
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

/** Reads stored opaque refresh token from `expo-secure-store`. */
export async function getRefreshToken(): Promise<string | null> {
  await tokenWriteChain;
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

/** Persists rotated access + refresh token pair strictly in `expo-secure-store`. */
export async function saveTokenPair(
  tokens: StoredTokenPair,
  shouldAbort?: () => boolean
): Promise<boolean> {
  let committed = false;
  await enqueueTokenWrite(async () => {
    if (shouldAbort?.()) return;
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken),
    ]);
    committed = true;
  });
  return committed;
}

/** Persists minimal non-secret session metadata in `expo-secure-store` for offline launch continuity. */
export async function savePersistedSessionUser(
  user: SessionUser,
  shouldAbort?: () => boolean
): Promise<boolean> {
  const minimal: SessionUser = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    department: user.department,
    ...(user.classOrSection ? { classOrSection: user.classOrSection } : {}),
    ...(user.rollOrStaffId ? { rollOrStaffId: user.rollOrStaffId } : {}),
    ...(user.mustRotatePassword ? { mustRotatePassword: true } : {}),
  };
  let committed = false;
  await enqueueTokenWrite(async () => {
    if (shouldAbort?.()) return;
    await SecureStore.setItemAsync(SESSION_USER_KEY, JSON.stringify(minimal));
    committed = true;
  });
  return committed;
}

/** Reads and validates minimal persisted session metadata from `expo-secure-store`. */
export async function getPersistedSessionUser(): Promise<SessionUser | null> {
  await tokenWriteChain;
  const raw = await SecureStore.getItemAsync(SESSION_USER_KEY).catch(() => null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SessionUser>;
    if (
      typeof parsed.id !== 'string' ||
      typeof parsed.fullName !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.department !== 'string' ||
      !parsed.role ||
      !VALID_ROLES.has(parsed.role)
    ) {
      return null;
    }
    return {
      id: parsed.id,
      fullName: parsed.fullName,
      email: parsed.email,
      role: parsed.role,
      department: parsed.department,
      ...(typeof parsed.classOrSection === 'string'
        ? { classOrSection: parsed.classOrSection }
        : {}),
      ...(typeof parsed.rollOrStaffId === 'string' ? { rollOrStaffId: parsed.rollOrStaffId } : {}),
      mustRotatePassword: Boolean(parsed.mustRotatePassword),
    };
  } catch {
    return null;
  }
}

/** Deletes stored auth tokens and session user snapshot cleanly from `expo-secure-store`. */
export async function clearTokens(): Promise<void> {
  await enqueueTokenWrite(async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY).catch(() => undefined),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY).catch(() => undefined),
      SecureStore.deleteItemAsync(SESSION_USER_KEY).catch(() => undefined),
    ]);
  });
}
