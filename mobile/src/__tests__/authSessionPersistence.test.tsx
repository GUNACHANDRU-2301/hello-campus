import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { apiRequest, refreshAccessTokenOnce } from '../api/apiClient';
import { ApiHttpError, BackendNotConnectedError } from '../api/apiErrors';
import { downloadAndOpenAuthorizedFile } from '../api/fileTransfer';
import {
  clearTokens,
  getAccessToken,
  getPersistedSessionUser,
  getRefreshToken,
  savePersistedSessionUser,
  saveTokenPair,
} from '../api/tokenStorage';
import type { AuthSession } from '../repositories/types';
import { useSessionStore } from '../store/sessionStore';

jest.mock('expo-file-system', () => ({
  File: Object.assign(
    jest.fn((dir: string, name: string) => ({ uri: `${dir}/${name}` })),
    { downloadFileAsync: jest.fn() }
  ),
  Paths: { cache: 'file:///cache' },
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));

type SessionUser = AuthSession['user'];

const STUDENT_USER: SessionUser = {
  id: 'u-stu-1',
  fullName: 'Ananya Student',
  email: 'ananya@campus.edu',
  role: 'student',
  department: 'CSE',
  classOrSection: 'III CSE A',
};

function makeResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? headers[name] ?? null,
    },
    json: async () => body,
  } as unknown as Response;
}

function makeRefreshOk(acc = 'acc-2', ref = 'ref-2') {
  return makeResponse(200, {
    accessToken: acc,
    refreshToken: ref,
    user: {
      id: STUDENT_USER.id,
      email: STUDENT_USER.email,
      fullName: STUDENT_USER.fullName,
      department: STUDENT_USER.department,
      roles: ['STUDENT'],
    },
  });
}

describe('Mobile Auth Refresh Resilience, Races & File Downloads', () => {
  const prevUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.hellocampus.edu';
    await clearTokens();
    await AsyncStorage.clear();
    await saveTokenPair({ accessToken: 'acc-1', refreshToken: 'ref-1' });
    await savePersistedSessionUser(STUDENT_USER);
    useSessionStore.setState({
      session: { accessToken: 'acc-1', user: STUDENT_USER },
      isDevPreview: false,
      sessionStatus: 'authenticated_verified',
      isSessionOffline: false,
      authEpoch: 1,
    });
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevUrl;
    globalThis.fetch = originalFetch;
  });

  it('preserves SecureStore credentials and marks offline on network error or timeout during refresh', async () => {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';

    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        makeResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } })
      )
      .mockRejectedValueOnce(abortErr) as unknown as typeof fetch;

    await expect(apiRequest('/api/v1/calendar/today')).rejects.toBeInstanceOf(
      BackendNotConnectedError
    );

    await expect(getAccessToken()).resolves.toBe('acc-1');
    await expect(getRefreshToken()).resolves.toBe('ref-1');
    await expect(getPersistedSessionUser()).resolves.toEqual(
      expect.objectContaining({ id: STUDENT_USER.id })
    );
    expect(useSessionStore.getState().session?.user.id).toBe(STUDENT_USER.id);
    expect(useSessionStore.getState().isSessionOffline).toBe(true);
    expect(useSessionStore.getState().sessionStatus).toBe('authenticated_cached');
  });

  it.each([500, 502, 503])(
    'preserves tokens and avoids blind refresh retries on HTTP %i (lost-response safety)',
    async (statusCode) => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(
          makeResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } })
        )
        .mockResolvedValueOnce(
          makeResponse(statusCode, { error: { code: 'UPSTREAM_ERROR', message: 'Cold start' } })
        );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      await expect(apiRequest('/api/v1/auth/me')).rejects.toMatchObject({ statusCode });

      const refreshCalls = fetchMock.mock.calls.filter((call) =>
        String(call[0]).endsWith('/api/v1/auth/refresh')
      );
      expect(refreshCalls).toHaveLength(1);
      await expect(getRefreshToken()).resolves.toBe('ref-1');
      expect(useSessionStore.getState().session).not.toBeNull();
      expect(useSessionStore.getState().isSessionOffline).toBe(true);
    }
  );

  it('respects Retry-After on HTTP 429 during refresh with one bounded retry and clears on 403/401', async () => {
    const fetch429 = jest
      .fn()
      .mockResolvedValueOnce(
        makeResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } })
      )
      .mockResolvedValueOnce(
        makeResponse(429, { error: { code: 'TOO_MANY_REQUESTS', message: 'Wait' } }, { 'retry-after': '0' })
      )
      .mockResolvedValueOnce(makeRefreshOk('acc-429', 'ref-429'))
      .mockResolvedValueOnce(makeResponse(200, { ok: true }));
    globalThis.fetch = fetch429 as unknown as typeof fetch;

    await expect(apiRequest<{ ok: boolean }>('/api/v1/calendar/today')).resolves.toEqual({ ok: true });
    await expect(getRefreshToken()).resolves.toBe('ref-429');

    // Terminal 403 (disabled account) clears credentials immediately
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        makeResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } })
      )
      .mockResolvedValueOnce(
        makeResponse(403, { error: { code: 'FORBIDDEN', message: 'Account disabled' } })
      ) as unknown as typeof fetch;

    await expect(apiRequest('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiHttpError);
    await expect(getAccessToken()).resolves.toBeNull();
    await expect(getRefreshToken()).resolves.toBeNull();
    await expect(getPersistedSessionUser()).resolves.toBeNull();
    expect(useSessionStore.getState().session).toBeNull();
  });

  it('coalesces simultaneous 401s, skips extra refresh for delayed 401s, and handles lost-response reuse', async () => {
    let refreshCount = 0;
    globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/auth/refresh')) {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 15));
        return makeRefreshOk('acc-2', 'ref-2');
      }
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (auth === 'Bearer acc-2') {
        return makeResponse(200, { path: url });
      }
      return makeResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } });
    }) as unknown as typeof fetch;

    const results = await Promise.all([
      apiRequest('/api/v1/a'),
      apiRequest('/api/v1/b'),
      apiRequest('/api/v1/c'),
    ]);
    expect(results).toHaveLength(3);
    expect(refreshCount).toBe(1);

    // Delayed 401 carrying old 'acc-1' sees 'acc-2' already saved and skips /refresh!
    await expect(refreshAccessTokenOnce('acc-1')).resolves.toBe('acc-2');
    expect(refreshCount).toBe(1);

    // Lost refresh response recovery limit: if rt-2 was lost after DB commit and later rejected with 401 reuse, clears session
    globalThis.fetch = jest.fn(async () =>
      makeResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Refresh token reuse detected' } })
    ) as unknown as typeof fetch;
    await expect(apiRequest('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiHttpError);
    await expect(SecureStore.getItemAsync('hello_campus.refresh_token')).resolves.toBeNull();
  });

  it('applies delayed-401 skip and transient preservation consistently on file downloads', async () => {
    const dlMock = File.downloadFileAsync as jest.Mock;
    dlMock
      .mockRejectedValueOnce(new Error('HTTP 401 Unauthorized'))
      .mockResolvedValueOnce({ uri: 'file:///cache/notes.pdf' });

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(makeRefreshOk('acc-dl', 'ref-dl'));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await downloadAndOpenAuthorizedFile(
      '/api/v1/files/f1/download',
      'notes.pdf',
      'Open notes'
    );
    expect(res.openedUrl).toBe('file:///cache/notes.pdf');
    expect(dlMock).toHaveBeenNthCalledWith(
      2,
      'https://api.hellocampus.edu/api/v1/files/f1/download',
      expect.anything(),
      expect.objectContaining({ headers: { Authorization: 'Bearer acc-dl' } })
    );

    // Transient refresh failure during file download preserves credentials
    dlMock.mockRejectedValueOnce(new Error('HTTP 401 Unauthorized'));
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        makeResponse(503, { error: { code: 'SERVICE_UNAVAILABLE', message: 'Busy' } })
      ) as unknown as typeof fetch;

    await expect(
      downloadAndOpenAuthorizedFile('/api/v1/files/f2/download', 'lab.pdf', 'Open lab')
    ).rejects.toBeInstanceOf(ApiHttpError);
    await expect(getRefreshToken()).resolves.toBe('ref-dl');
  });
});
