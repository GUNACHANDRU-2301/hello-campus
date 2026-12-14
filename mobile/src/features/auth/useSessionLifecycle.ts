import type { QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { registerAuthConnectivityRecoveryListener } from '../../api/apiClient';
import { getAccessToken, getRefreshToken } from '../../api/tokenStorage';
import { getApiBaseUrl } from '../../config/apiConfig';
import { defaultAuthRepository, isTransientAuthError } from '../../repositories/authRepository';
import type { AuthRepository } from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';

/**
 * Coordinates cold-launch SecureStore session restoration, foreground AppState revalidation,
 * and automatic recovery when connectivity returns after an offline boot.
 */
export async function revalidateStoredSession(
  authRepository: AuthRepository,
  queryClient: QueryClient
): Promise<void> {
  if (!getApiBaseUrl()) return;
  const store = useSessionStore.getState();
  if (store.isDevPreview) return;

  const startEpoch = store.authEpoch;
  const [accessToken, refreshToken] = await Promise.all([getAccessToken(), getRefreshToken()]);
  if (!accessToken && !refreshToken) {
    if (!useSessionStore.getState().session) {
      useSessionStore.setState({ sessionStatus: 'unauthenticated', isSessionOffline: false });
    }
    return;
  }

  const wasOfflineOrUnverified = store.isSessionOffline || store.sessionStatus !== 'authenticated_verified';
  try {
    const check = authRepository.verifyCurrentSession
      ? await authRepository.verifyCurrentSession()
      : await authRepository
          .getCurrentSession()
          .then((session) => (session ? { session, verified: true } : null));
    const latest = useSessionStore.getState();
    if (latest.authEpoch !== startEpoch || latest.isDevPreview) {
      return;
    }
    if (check) {
      const wasIdentityChanged =
        latest.session?.user.fullName !== check.session.user.fullName ||
        latest.session?.user.rollOrStaffId !== check.session.user.rollOrStaffId ||
        latest.session?.user.department !== check.session.user.department ||
        latest.session?.user.classOrSection !== check.session.user.classOrSection;
      if (check.verified) {
        latest.markSessionVerified(check.session);
        if (wasOfflineOrUnverified || wasIdentityChanged) {
          void queryClient.invalidateQueries();
        }
      } else {
        latest.setSession(check.session, 'cached');
      }
      return;
    }
    latest.clearSession();
    queryClient.clear();
  } catch (err) {
    const latest = useSessionStore.getState();
    if (latest.authEpoch !== startEpoch || latest.isDevPreview) {
      return;
    }
    if (isTransientAuthError(err)) {
      if (latest.session) {
        latest.markSessionOfflinePending();
      } else {
        // Keep stored tokens intact in SecureStore so next foreground/retry can restore cleanly.
        useSessionStore.setState({ sessionStatus: 'unauthenticated', isSessionOffline: false });
      }
    }
  }
}

export function useSessionLifecycle(
  queryClient: QueryClient,
  authRepository: AuthRepository = defaultAuthRepository
): void {
  const inFlightRef = useRef<Promise<void> | null>(null);

  const runRevalidation = useCallback(() => {
    if (!inFlightRef.current) {
      inFlightRef.current = revalidateStoredSession(authRepository, queryClient).finally(() => {
        inFlightRef.current = null;
      });
    }
    return inFlightRef.current;
  }, [authRepository, queryClient]);

  useEffect(() => {
    if (!getApiBaseUrl()) return;
    useSessionStore.getState().beginSessionHydration();
    void runRevalidation();
  }, [runRevalidation]);

  useEffect(() => {
    registerAuthConnectivityRecoveryListener(() => {
      void runRevalidation();
    });
    return () => {
      registerAuthConnectivityRecoveryListener(null);
    };
  }, [runRevalidation]);

  useEffect(() => {
    let previousState: AppStateStatus =
      (AppState.currentState as AppStateStatus | null | undefined) ?? 'active';
    const sub = AppState.addEventListener('change', (nextState) => {
      const resumed =
        (previousState === 'background' || previousState === 'inactive') &&
        nextState === 'active';
      previousState = nextState;
      if (resumed) {
        void runRevalidation();
      }
    });
    return () => {
      sub.remove();
    };
  }, [runRevalidation]);
}
