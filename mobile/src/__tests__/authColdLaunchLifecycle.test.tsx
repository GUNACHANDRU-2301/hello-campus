import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import {
  clearTokens,
  getAccessToken,
  getPersistedSessionUser,
  getRefreshToken,
  savePersistedSessionUser,
  saveTokenPair,
} from '../api/tokenStorage';
import { useLoginForm } from '../features/auth/useLoginForm';
import { revalidateStoredSession, useSessionLifecycle } from '../features/auth/useSessionLifecycle';
import { RootNavigator } from '../navigation/RootNavigator';
import { defaultAuthRepository } from '../repositories/authRepository';
import type { AuthSession } from '../repositories/types';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

type SessionUser = AuthSession['user'];

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

const FACULTY_USER: SessionUser = {
  id: 'u-fac-1',
  fullName: 'Dr. Meera Faculty',
  email: 'meera@campus.edu',
  role: 'faculty',
  department: 'CSE',
};

function okJson(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}

describe('Mobile Cold Launch Continuity, Foreground Recovery, Logout Race & Cache Isolation', () => {
  const prevUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.hellocampus.edu';
    await clearTokens();
    await AsyncStorage.clear();
    useUiStore.setState({ isOnboardingDismissed: true, isServerWakingUp: false });
    useSessionStore.setState({
      session: null,
      isDevPreview: false,
      sessionStatus: 'unauthenticated',
      isSessionOffline: false,
      authEpoch: 0,
    });
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevUrl;
    globalThis.fetch = originalFetch;
  });

  it('restores offline cached session across cold restart, shows offline banner, and verifies on foreground resume', async () => {
    await saveTokenPair({ accessToken: 'acc-fac-1', refreshToken: 'ref-fac-1' });
    await savePersistedSessionUser(FACULTY_USER);

    let online = false;
    globalThis.fetch = jest.fn(async (url: string) => {
      if (!online) throw new TypeError('Network request failed');
      if (url.endsWith('/api/v1/auth/me')) {
        return okJson(200, {
          user: {
            id: FACULTY_USER.id,
            email: FACULTY_USER.email,
            fullName: FACULTY_USER.fullName,
            department: FACULTY_USER.department,
            roles: ['FACULTY'],
          },
        });
      }
      return okJson(200, { classes: [], pendingReviews: [] });
    }) as unknown as typeof fetch;

    const listeners = new Set<(state: AppStateStatus) => void>();
    const appStateSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      listeners.add(fn as (state: AppStateStatus) => void);
      return { remove: () => listeners.delete(fn as (state: AppStateStatus) => void) };
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const invalidateSpy = jest.spyOn(qc, 'invalidateQueries');

    function LifecycleHarness() {
      useSessionLifecycle(qc, defaultAuthRepository);
      return <RootNavigator />;
    }

    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={qc}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <LifecycleHarness />
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => expect(tree.getByTestId('session-offline-banner')).toBeTruthy());
    expect(useSessionStore.getState().session?.user.id).toBe(FACULTY_USER.id);
    expect(useSessionStore.getState().sessionStatus).toBe('authenticated_cached');
    await expect(getRefreshToken()).resolves.toBe('ref-fac-1');

    // Connectivity returns and app comes back to foreground -> revalidates & hides offline banner
    online = true;
    await act(async () => {
      listeners.forEach((fn) => fn('background'));
      listeners.forEach((fn) => fn('active'));
    });

    await waitFor(() => expect(tree.queryByTestId('session-offline-banner')).toBeNull());
    expect(useSessionStore.getState().sessionStatus).toBe('authenticated_verified');
    expect(invalidateSpy).toHaveBeenCalled();
    appStateSpy.mockRestore();
  });

  it('never resurrects a logged-out session if an in-flight /refresh completes after logout', async () => {
    await saveTokenPair({ accessToken: 'old-acc', refreshToken: 'old-ref' });
    await savePersistedSessionUser(FACULTY_USER);
    useSessionStore.getState().setSession({ accessToken: 'old-acc', user: FACULTY_USER }, 'verified');

    let resolveRefresh!: (val: Response) => void;
    globalThis.fetch = jest.fn(async (url: string) => {
      if (url.endsWith('/api/v1/auth/me')) {
        return okJson(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        });
      }
      return okJson(200, { message: 'Signed out cleanly' });
    }) as unknown as typeof fetch;

    const qc = new QueryClient();
    const pendingRevalidation = revalidateStoredSession(defaultAuthRepository, qc);
    await waitFor(() => expect(resolveRefresh).toBeDefined());

    await defaultAuthRepository.logout();
    useSessionStore.getState().clearSession();

    resolveRefresh(
      okJson(200, {
        accessToken: 'stale-acc',
        refreshToken: 'stale-ref',
        user: {
          id: FACULTY_USER.id,
          email: FACULTY_USER.email,
          fullName: FACULTY_USER.fullName,
          roles: ['FACULTY'],
        },
      })
    );
    await pendingRevalidation;

    expect(useSessionStore.getState().session).toBeNull();
    await expect(getAccessToken()).resolves.toBeNull();
    await expect(getRefreshToken()).resolves.toBeNull();
    await expect(getPersistedSessionUser()).resolves.toBeNull();
  });

  it('clears cached profile and React Query data cleanly on account switch', async () => {
    await AsyncStorage.setItem('hello_campus.cached_profile', JSON.stringify({ id: 'old-stu' }));
    await savePersistedSessionUser({
      id: 'old-stu',
      fullName: 'Old Student',
      email: 'old@campus.edu',
      role: 'student',
      department: 'ECE',
    });

    const qc = new QueryClient();
    qc.setQueryData(['student-home'], { stale: true });
    const clearQcSpy = jest.spyOn(qc, 'clear');

    globalThis.fetch = jest.fn(async () =>
      okJson(200, {
        accessToken: 'new-acc',
        refreshToken: 'new-ref',
        user: {
          id: 'new-fac',
          email: 'newfac@campus.edu',
          fullName: 'New Faculty',
          department: 'CSE',
          roles: ['FACULTY'],
        },
      })
    ) as unknown as typeof fetch;

    const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useLoginForm(), { wrapper });

    await act(async () => {
      result.current.setIdentifier('newfac@campus.edu');
      result.current.setPassword('CampusPass!123');
    });
    await act(async () => {
      result.current.submit();
    });

    await waitFor(() => expect(useSessionStore.getState().session?.user.id).toBe('new-fac'));
    expect(clearQcSpy).toHaveBeenCalled();
    expect(qc.getQueryData(['student-home'])).toBeUndefined();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('hello_campus.cached_profile');
  });

  it('synchronizes updated student name and register number without forcing logout', async () => {
    await saveTokenPair({ accessToken: 'acc-live', refreshToken: 'ref-live' });
    useSessionStore.setState({
      session: {
        accessToken: 'acc-live',
        user: {
          id: 'u-stu-1',
          fullName: 'Old Student Name',
          email: 'stu@campus.edu',
          role: 'student',
          department: 'CS',
          classOrSection: 'CS-A',
          rollOrStaffId: '25CS01',
        },
      },
      isDevPreview: false,
      sessionStatus: 'authenticated_verified',
      isSessionOffline: false,
    });

    const qc = new QueryClient();
    const invSpy = jest.spyOn(qc, 'invalidateQueries');
    globalThis.fetch = jest.fn(async () =>
      okJson(200, {
        user: {
          id: 'u-stu-1',
          email: 'stu@campus.edu',
          fullName: 'Updated Student Name',
          department: 'CS',
          classOrSection: 'CS-A',
          rollOrStaffId: '25CS99',
          roles: ['STUDENT'],
        },
      })
    ) as unknown as typeof fetch;

    await revalidateStoredSession(defaultAuthRepository, qc);

    const updated = useSessionStore.getState();
    expect(updated.sessionStatus).toBe('authenticated_verified');
    expect(updated.session?.user.fullName).toBe('Updated Student Name');
    expect(updated.session?.user.rollOrStaffId).toBe('25CS99');
    expect(invSpy).toHaveBeenCalled();
    await expect(getPersistedSessionUser()).resolves.toMatchObject({
      fullName: 'Updated Student Name',
      rollOrStaffId: '25CS99',
    });
  });
});
