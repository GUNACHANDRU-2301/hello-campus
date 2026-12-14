import AsyncStorage from '@react-native-async-storage/async-storage';

import { apiRequest } from '../api/apiClient';
import { ApiHttpError, BackendNotConnectedError } from '../api/apiErrors';
import {
  type BackendAuthUserDto,
  type BackendLoginResponseDto,
  mapBackendUserToSession,
} from '../api/authMapper';
import {
  clearTokens,
  getAccessToken,
  getPersistedSessionUser,
  getRefreshToken,
  savePersistedSessionUser,
  saveTokenPair,
} from '../api/tokenStorage';
import { getApiBaseUrl } from '../config/apiConfig';
import { unregisterPushDeviceForUser } from '../services/pushNotifications';
import { useSessionStore } from '../store/sessionStore';
import type { AuthRepository, AuthSession, ChangePasswordInput } from './types';

export { BackendNotConnectedError };

export function isTransientAuthError(error: unknown): boolean {
  if (error instanceof BackendNotConnectedError) return true;
  if (error instanceof ApiHttpError) {
    return error.statusCode === 429 || error.statusCode >= 500;
  }
  return error instanceof TypeError;
}

/**
 * Live AuthRepository backed by `/api/v1/auth/*` and `expo-secure-store`.
 * Role and identity fields come strictly from server responses.
 */
export const defaultAuthRepository: AuthRepository = {
  async login(identifier: string, password: string): Promise<AuthSession> {
    const previousPersisted = await getPersistedSessionUser();
    const loginEpoch = useSessionStore.getState().beginAuthTransition();
    const res = await apiRequest<BackendLoginResponseDto>('/api/v1/auth/login', {
      method: 'POST',
      auth: false,
      body: { identifier: identifier.trim(), password },
    });
    const session = mapBackendUserToSession(res.user, res.accessToken);
    if (previousPersisted && previousPersisted.id !== session.user.id) {
      await AsyncStorage.removeItem('hello_campus.cached_profile').catch(() => undefined);
    }
    const isEpochStale = () => useSessionStore.getState().authEpoch !== loginEpoch;
    await Promise.all([
      saveTokenPair({ accessToken: res.accessToken, refreshToken: res.refreshToken }, isEpochStale),
      savePersistedSessionUser(session.user, isEpochStale),
    ]);
    return session;
  },

  async logout(): Promise<void> {
    useSessionStore.getState().beginAuthTransition();
    const currentUserId = useSessionStore.getState().session?.user.id;
    await unregisterPushDeviceForUser(currentUserId);
    const refreshToken = await getRefreshToken();
    try {
      if (getApiBaseUrl()) {
        await apiRequest<{ readonly message: string }>('/api/v1/auth/logout', {
          method: 'POST',
          body: refreshToken ? { refreshToken } : {},
        });
      }
    } catch {
      // Offline/unreachable server must still clear local SecureStore tokens safely.
    } finally {
      await Promise.all([
        clearTokens(),
        AsyncStorage.removeItem('hello_campus.cached_profile').catch(() => undefined),
      ]);
    }
  },

  async verifyCurrentSession(): Promise<{
    readonly session: AuthSession;
    readonly verified: boolean;
  } | null> {
    if (!getApiBaseUrl()) return null;
    const startEpoch = useSessionStore.getState().authEpoch;
    const [accessToken, refreshToken, persistedUser] = await Promise.all([
      getAccessToken(),
      getRefreshToken(),
      getPersistedSessionUser(),
    ]);
    if (!accessToken && !refreshToken) return null;
    if (useSessionStore.getState().authEpoch !== startEpoch) return null;

    if (persistedUser && !useSessionStore.getState().session) {
      useSessionStore
        .getState()
        .setSession({ accessToken: accessToken ?? '', user: persistedUser }, 'cached');
    }

    try {
      const res = await apiRequest<{ readonly user: BackendAuthUserDto }>('/api/v1/auth/me');
      if (useSessionStore.getState().authEpoch !== startEpoch) return null;
      const latestAccess = (await getAccessToken()) ?? accessToken ?? '';
      const verified = mapBackendUserToSession(res.user, latestAccess);
      await savePersistedSessionUser(
        verified.user,
        () => useSessionStore.getState().authEpoch !== startEpoch
      );
      if (useSessionStore.getState().authEpoch !== startEpoch) return null;
      return { session: verified, verified: true };
    } catch (err) {
      if (useSessionStore.getState().authEpoch !== startEpoch) return null;
      if (isTransientAuthError(err)) {
        if (persistedUser) {
          useSessionStore.getState().markSessionOfflinePending();
          return {
            session: {
              accessToken: (await getAccessToken()) ?? accessToken ?? '',
              user: persistedUser,
            },
            verified: false,
          };
        }
        throw err;
      }
      await clearTokens();
      return null;
    }
  },

  async getCurrentSession(): Promise<AuthSession | null> {
    const result = await this.verifyCurrentSession!();
    return result ? result.session : null;
  },

  supportsPasswordReset(): boolean {
    return false;
  },

  async changePassword(input: ChangePasswordInput): Promise<void> {
    await apiRequest<{ readonly message: string }>('/api/v1/auth/change-password', {
      method: 'POST',
      body: input,
    });
  },
};
