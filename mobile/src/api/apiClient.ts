import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  API_REQUEST_TIMEOUT_MS,
  COLD_START_NOTICE_DELAY_MS,
  getApiBaseUrl,
  REFRESH_REQUEST_TIMEOUT_MS,
} from '../config/apiConfig';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ApiHttpError, BackendNotConnectedError } from './apiErrors';
import {
  isSafeRetryableRefreshStatus,
  isTerminalRefreshHttpError,
  parseRetryAfterMs,
} from './authErrorClassification';
import { type BackendLoginResponseDto, mapBackendUserToSession } from './authMapper';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  savePersistedSessionUser,
  saveTokenPair,
} from './tokenStorage';

export interface ApiRequestOptions {
  readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly body?: unknown;
  readonly auth?: boolean;
  readonly isRetry?: boolean;
}

let inFlightRefresh: Promise<string | null> | null = null;
let wakingRequestsCount = 0;
let connectivityRecoveryListener: (() => void) | null = null;

/** Registers an app-level session verification callback invoked when connectivity returns. */
export function registerAuthConnectivityRecoveryListener(listener: (() => void) | null): void {
  connectivityRecoveryListener = listener;
}

function beginColdStartWatch(): () => void {
  let triggered = false;
  const timer = setTimeout(() => {
    triggered = true;
    wakingRequestsCount += 1;
    useUiStore.getState().setServerWakingUp(true);
  }, COLD_START_NOTICE_DELAY_MS);

  return () => {
    clearTimeout(timer);
    if (triggered) {
      wakingRequestsCount = Math.max(0, wakingRequestsCount - 1);
      if (wakingRequestsCount === 0) {
        useUiStore.getState().setServerWakingUp(false);
      }
    }
  };
}

async function parseErrorEnvelope(
  res: Response
): Promise<{ readonly code: string; readonly message: string }> {
  try {
    const json = (await res.json()) as {
      readonly error?: {
        readonly code?: string;
        readonly message?: string;
        readonly details?: readonly { readonly message?: string }[];
      };
      readonly message?: string;
    };
    const firstDetail = json.error?.details?.[0]?.message;
    return {
      code: json.error?.code ?? 'API_ERROR',
      message:
        firstDetail ?? json.error?.message ?? json.message ?? `Request failed (${res.status})`,
    };
  } catch {
    return { code: 'API_ERROR', message: `Request failed with status ${res.status}` };
  }
}

function formatNetworkFailureMessage(baseUrl: string, err: unknown): string {
  if (err instanceof Error && err.name === 'AbortError') {
    return 'Server timed out waiting for a response. Please try again.';
  }
  if (__DEV__) {
    try {
      const host = new URL(baseUrl).host;
      return `Cannot reach backend at ${host}. Check Wi-Fi, firewall, and backend server.`;
    } catch {
      return 'Invalid EXPO_PUBLIC_API_BASE_URL format. Check mobile/.env.';
    }
  }
  return 'Server not connected. Check backend availability and network connection.';
}

async function rawFetch(
  baseUrl: string,
  path: string,
  init: RequestInit,
  timeoutMs: number = API_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const stopWatch = beginColdStartWatch();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(`${baseUrl}${path}`, { ...init, signal: controller.signal });
  } catch (err) {
    throw new BackendNotConnectedError(formatNetworkFailureMessage(baseUrl, err));
  } finally {
    clearTimeout(timeoutId);
    stopWatch();
  }
}

async function forceClearSession(): Promise<void> {
  await Promise.all([
    clearTokens(),
    AsyncStorage.removeItem('hello_campus.cached_profile').catch(() => undefined),
  ]);
  useSessionStore.getState().clearSession();
}

function postRefreshRequest(baseUrl: string, refreshToken: string): Promise<Response> {
  return rawFetch(
    baseUrl,
    '/api/v1/auth/refresh',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    },
    REFRESH_REQUEST_TIMEOUT_MS
  );
}

async function performRefreshWithRotation(baseUrl: string): Promise<string | null> {
  const startEpoch = useSessionStore.getState().authEpoch;
  const refreshToken = await getRefreshToken();
  if (!refreshToken) {
    if (useSessionStore.getState().authEpoch === startEpoch) {
      await forceClearSession();
    }
    return null;
  }

  let res: Response;
  try {
    res = await postRefreshRequest(baseUrl, refreshToken);
    if (!res.ok && isSafeRetryableRefreshStatus(res.status)) {
      const waitMs = parseRetryAfterMs(res.headers?.get?.('retry-after'));
      await new Promise<void>((resolve) => {
        setTimeout(resolve, waitMs);
      });
      if (
        useSessionStore.getState().authEpoch !== startEpoch ||
        (await getRefreshToken()) !== refreshToken
      ) {
        return null;
      }
      res = await postRefreshRequest(baseUrl, refreshToken);
    }
  } catch (err) {
    // Transient network/timeout outage must never wipe valid saved credentials.
    if (useSessionStore.getState().authEpoch === startEpoch) {
      useSessionStore.getState().markSessionOfflinePending();
    }
    throw err;
  }

  if (useSessionStore.getState().authEpoch !== startEpoch) {
    return null;
  }

  if (!res.ok) {
    const errInfo = await parseErrorEnvelope(res);
    if (isTerminalRefreshHttpError(res.status, errInfo.code)) {
      await forceClearSession();
    } else {
      useSessionStore.getState().markSessionOfflinePending();
    }
    throw new ApiHttpError(res.status, errInfo.code, errInfo.message);
  }

  const data = (await res.json()) as BackendLoginResponseDto;
  if (useSessionStore.getState().authEpoch !== startEpoch) {
    return null;
  }

  const nextSession = mapBackendUserToSession(data.user, data.accessToken);
  const isEpochStale = () => useSessionStore.getState().authEpoch !== startEpoch;
  const [tokensSaved] = await Promise.all([
    saveTokenPair({ accessToken: data.accessToken, refreshToken: data.refreshToken }, isEpochStale),
    savePersistedSessionUser(nextSession.user, isEpochStale),
  ]);
  if (!tokensSaved || isEpochStale()) {
    await forceClearSession();
    return null;
  }
  useSessionStore.getState().markSessionVerified(nextSession);
  return data.accessToken;
}

async function refreshSessionOnce(
  baseUrl: string,
  failedAccessToken?: string
): Promise<string | null> {
  const latestAccess = await getAccessToken();
  if (failedAccessToken && latestAccess && latestAccess !== failedAccessToken) {
    return latestAccess;
  }
  if (!inFlightRefresh) {
    inFlightRefresh = performRefreshWithRotation(baseUrl).finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

export function refreshAccessTokenOnce(failedAccessToken?: string): Promise<string | null> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return Promise.resolve(null);
  return refreshSessionOnce(baseUrl, failedAccessToken);
}

/**
 * Typed HTTP/multipart client with SecureStore bearer attachment, single-flight 401 refresh
 * rotation, session clearing on refresh failure, and Neon cold-start detection.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new BackendNotConnectedError(
      'API base URL is not configured (set EXPO_PUBLIC_API_BASE_URL in mobile/.env).'
    );
  }

  const requireAuth = options.auth !== false;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = isFormData ? {} : { 'Content-Type': 'application/json' };
  let sentAccessToken: string | undefined;
  if (requireAuth) {
    const token = await getAccessToken();
    if (token) {
      sentAccessToken = token;
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const bodyInit =
    options.body === undefined
      ? undefined
      : isFormData
        ? (options.body as FormData)
        : JSON.stringify(options.body);

  const res = await rawFetch(baseUrl, path, {
    method: options.method ?? 'GET',
    headers,
    ...(bodyInit !== undefined ? { body: bodyInit } : {}),
  });

  if (res.status === 401 && requireAuth && !options.isRetry) {
    const nextToken = await refreshSessionOnce(baseUrl, sentAccessToken);
    if (!nextToken) {
      throw new ApiHttpError(401, 'UNAUTHORIZED', 'Session expired. Please sign in again.');
    }
    return apiRequest<T>(path, { ...options, isRetry: true });
  }

  if (!res.ok) {
    const errInfo = await parseErrorEnvelope(res);
    if (res.status === 403 && errInfo.code === 'PASSWORD_CHANGE_REQUIRED') {
      useSessionStore.getState().requirePasswordChange();
    }
    throw new ApiHttpError(res.status, errInfo.code, errInfo.message);
  }

  if (
    requireAuth &&
    path !== '/api/v1/auth/me' &&
    path !== '/api/v1/auth/refresh' &&
    path !== '/api/v1/auth/logout' &&
    useSessionStore.getState().isSessionOffline
  ) {
    connectivityRecoveryListener?.();
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}
