import { apiRequest } from '../api/apiClient';
import { BackendNotConnectedError } from '../api/apiErrors';
import {
  type BackendAuthUserDto,
  type BackendLoginResponseDto,
  mapBackendUserToSession,
} from '../api/authMapper';
import { clearTokens, getAccessToken, getRefreshToken, saveTokenPair } from '../api/tokenStorage';
import { getApiBaseUrl } from '../config/apiConfig';
import { unregisterPushDeviceForUser } from '../services/pushNotifications';
import { useSessionStore } from '../store/sessionStore';
import type { AuthRepository, AuthSession, ChangePasswordInput } from './types';

export { BackendNotConnectedError };

/**
 * Live AuthRepository backed by `/api/v1/auth/*` and `expo-secure-store`.
 * Role and identity fields come strictly from server responses.
 */
export const defaultAuthRepository: AuthRepository = {
  async login(identifier: string, password: string): Promise<AuthSession> {
    const res = await apiRequest<BackendLoginResponseDto>('/api/v1/auth/login', {
      method: 'POST',
      auth: false,
      body: { identifier: identifier.trim(), password },
    });
    await saveTokenPair({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    return mapBackendUserToSession(res.user, res.accessToken);
  },

  async logout(): Promise<void> {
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
      await clearTokens();
    }
  },

  async getCurrentSession(): Promise<AuthSession | null> {
    if (!getApiBaseUrl()) return null;
    const [accessToken, refreshToken] = await Promise.all([getAccessToken(), getRefreshToken()]);
    if (!accessToken && !refreshToken) return null;

    try {
      const res = await apiRequest<{ readonly user: BackendAuthUserDto }>('/api/v1/auth/me');
      const latestAccess = (await getAccessToken()) ?? accessToken ?? '';
      return mapBackendUserToSession(res.user, latestAccess);
    } catch {
      return null;
    }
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
