import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import React from 'react';

import { apiRequest } from '../api/apiClient';
import { ApiHttpError, BackendNotConnectedError } from '../api/apiErrors';
import { mapServerRolesToMobileRole } from '../api/authMapper';
import { getAccessToken, getRefreshToken } from '../api/tokenStorage';
import { WakingUpBanner } from '../components';
import { COLD_START_NOTICE_DELAY_MS } from '../config/apiConfig';
import { createAppQueryClient } from '../config/queryClient';
import { defaultAuthRepository } from '../repositories/authRepository';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe('Mobile B6a API client, SecureStore tokens & refresh rotation', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.50:4000';
    useSessionStore.setState({ session: null, isDevPreview: false });
    useUiStore.setState({ isServerWakingUp: false });
    await SecureStore.deleteItemAsync('hello_campus.access_token');
    await SecureStore.deleteItemAsync('hello_campus.refresh_token');
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
    globalThis.fetch = originalFetch;
  });

  it('maps server roles strictly and saves tokens in SecureStore (never AsyncStorage)', async () => {
    expect(mapServerRolesToMobileRole(['STUDENT'])).toBe('student');
    expect(mapServerRolesToMobileRole(['FACULTY'])).toBe('faculty');
    expect(mapServerRolesToMobileRole(['DEPARTMENT_ADMIN'])).toBe('admin');

    globalThis.fetch = jest.fn(async () =>
      jsonResponse(200, {
        accessToken: 'acc-1',
        refreshToken: 'ref-1',
        user: {
          id: 'u1',
          email: 'stu@campus.edu',
          fullName: 'Sam Student',
          department: 'CS',
          classOrSection: 'CS-A',
          roles: ['STUDENT'],
        },
      })
    ) as unknown as typeof fetch;

    const session = await defaultAuthRepository.login('stu@campus.edu', 'Password123!');
    expect(session.user.role).toBe('student');
    expect(session.user.department).toBe('CS');
    await expect(getAccessToken()).resolves.toBe('acc-1');
    await expect(getRefreshToken()).resolves.toBe('ref-1');
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('refreshes once with rotation on 401 and retries original request', async () => {
    await SecureStore.setItemAsync('hello_campus.access_token', 'expired-acc');
    await SecureStore.setItemAsync('hello_campus.refresh_token', 'ref-1');

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          accessToken: 'acc-2',
          refreshToken: 'ref-2',
          user: { id: 'u1', email: 's@campus.edu', fullName: 'Sam', roles: ['STUDENT'] },
        })
      )
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const result = await apiRequest<{ ok: boolean }>('/api/v1/calendar/today');
    expect(result.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(3);
    await expect(getAccessToken()).resolves.toBe('acc-2');
    await expect(getRefreshToken()).resolves.toBe('ref-2');
  });

  it('clears SecureStore tokens and session on refresh failure and on offline logout', async () => {
    await SecureStore.setItemAsync('hello_campus.access_token', 'expired-acc');
    await SecureStore.setItemAsync('hello_campus.refresh_token', 'revoked-ref');
    useSessionStore.getState().setSession({
      accessToken: 'expired-acc',
      user: { id: 'u1', fullName: 'Sam', email: 's@campus.edu', role: 'student', department: 'CS' },
    });

    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } })
      )
      .mockResolvedValueOnce(
        jsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Revoked' } })
      ) as unknown as typeof fetch;

    await expect(apiRequest('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiHttpError);
    await expect(getAccessToken()).resolves.toBeNull();
    await expect(getRefreshToken()).resolves.toBeNull();
    expect(useSessionStore.getState().session).toBeNull();

    // Logout clears tokens even when backend is unreachable
    await SecureStore.setItemAsync('hello_campus.access_token', 'acc-x');
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await defaultAuthRepository.logout();
    await expect(getAccessToken()).resolves.toBeNull();
  });

  it('never retries BackendNotConnectedError in QueryClient and surfaces waking-up notice on slow responses', async () => {
    const qc = createAppQueryClient();
    const retryFn = qc.getDefaultOptions().queries?.retry as (
      count: number,
      err: unknown
    ) => boolean;
    expect(retryFn(0, new BackendNotConnectedError())).toBe(false);
    expect(retryFn(0, new ApiHttpError(401, 'UNAUTHORIZED', 'no'))).toBe(false);

    jest.useFakeTimers();
    let resolveFetch!: (val: Response) => void;
    globalThis.fetch = jest.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    ) as unknown as typeof fetch;

    const tree = await render(
      <ThemeProvider initialMode="light">
        <WakingUpBanner />
      </ThemeProvider>
    );
    expect(tree.queryByTestId('server-waking-up-banner')).toBeNull();

    const reqPromise = apiRequest('/health', { auth: false });
    await act(async () => {
      jest.advanceTimersByTime(COLD_START_NOTICE_DELAY_MS + 50);
    });
    expect(useUiStore.getState().isServerWakingUp).toBe(true);
    expect(tree.getByText('Server is waking up')).toBeTruthy();

    resolveFetch(jsonResponse(200, { status: 'ok' }));
    await act(async () => {
      await reqPromise;
    });
    expect(useUiStore.getState().isServerWakingUp).toBe(false);
    jest.useRealTimers();
  });

  it('surfaces distinct actionable errors for unconfigured URL, network error, 400 validation, and 401', async () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    await expect(defaultAuthRepository.login('stu@campus.edu', 'Pass1234')).rejects.toThrow(
      /EXPO_PUBLIC_API_BASE_URL/
    );

    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://10.155.4.88:4000';
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(defaultAuthRepository.login('stu@campus.edu', 'Pass1234')).rejects.toThrow(
      /10\.155\.4\.88:4000/
    );

    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [{ field: 'email', message: 'Valid institutional email is required' }],
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(401, {
          error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
        })
      ) as unknown as typeof fetch;

    await expect(defaultAuthRepository.login('bad-id', 'Pass1234')).rejects.toThrow(
      /Valid institutional email is required/
    );
    await expect(defaultAuthRepository.login('stu@campus.edu', 'WrongPass!')).rejects.toThrow(
      /Invalid email or password/
    );
  });

  it('sends single-field identifier payload and switches session to mustRotatePassword on 403 PASSWORD_CHANGE_REQUIRED', async () => {
    await SecureStore.setItemAsync('hello_campus.access_token', 'tok-temp');
    useSessionStore.getState().setSession({
      accessToken: 'tok-temp',
      user: {
        id: 'u1',
        fullName: 'Sam Student',
        email: 'student1.demo@campus.edu',
        rollOrStaffId: 'DEMO2601',
        role: 'student',
        department: 'CS',
        mustRotatePassword: false,
      },
    });

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(403, {
          error: {
            code: 'PASSWORD_CHANGE_REQUIRED',
            message: 'You must change your password before accessing this resource',
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          accessToken: 'acc-id-1',
          refreshToken: 'ref-id-1',
          user: {
            id: 'u1',
            email: 'student1.demo@campus.edu',
            fullName: 'Sam Student',
            mustRotatePassword: true,
            roles: ['STUDENT'],
          },
        })
      );
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    await expect(apiRequest('/api/v1/announcements')).rejects.toMatchObject({
      statusCode: 403,
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
    expect(useSessionStore.getState().session?.user.mustRotatePassword).toBe(true);

    const session = await defaultAuthRepository.login('  DEMO2601 ', '14052004');
    expect(session.user.mustRotatePassword).toBe(true);
    const secondCallInit = (mockFetch.mock.calls[1] as [string, RequestInit])[1];
    expect(JSON.parse(secondCallInit.body as string)).toEqual({
      identifier: 'DEMO2601',
      password: '14052004',
    });
  });
});
