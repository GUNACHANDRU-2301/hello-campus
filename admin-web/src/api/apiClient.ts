import {
  clearMemoryTokens,
  getMemoryAccessToken,
  getMemoryRefreshToken,
  setMemoryTokens,
} from "./tokenMemory";
import type { AuthUserDto, LoginResponseDto } from "./types";

export interface ApiErrorDetail {
  readonly field?: string;
  readonly message: string;
}

export class ApiHttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: readonly ApiErrorDetail[];

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details: readonly ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = "ApiHttpError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function resolveWebApiBaseUrl(): string {
  const raw =
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? "";
  if (!raw) return "";
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Invalid VITE_API_BASE_URL format");
  }
  if (parsed.username || parsed.password) {
    throw new Error("VITE_API_BASE_URL must not contain embedded credentials");
  }
  if (import.meta.env.PROD && parsed.protocol !== "https:") {
    throw new Error(
      "Production Admin Web builds require an https:// VITE_API_BASE_URL",
    );
  }
  return raw.replace(/\/+$/, "");
}

interface SessionHooks {
  onRefreshed?: (user: AuthUserDto) => void;
  onCleared?: () => void;
  onPasswordChangeRequired?: () => void;
}

let hooks: SessionHooks = {};
let inFlightRefresh: Promise<string | null> | null = null;

export function registerApiSessionHooks(nextHooks: SessionHooks): void {
  hooks = nextHooks;
}

async function parseError(res: Response): Promise<{
  code: string;
  message: string;
  details: readonly ApiErrorDetail[];
}> {
  try {
    const json = (await res.json()) as {
      readonly error?: {
        readonly code?: string;
        readonly message?: string;
        readonly details?: readonly {
          readonly field?: string;
          readonly message?: string;
        }[];
      };
      readonly message?: string;
    };
    const details = (json.error?.details ?? [])
      .filter((d): d is ApiErrorDetail => typeof d?.message === "string")
      .map((d) => ({
        ...(d.field ? { field: d.field } : {}),
        message: d.message,
      }));
    const detail = details[0]?.message;
    return {
      code: json.error?.code ?? "API_ERROR",
      message:
        detail ??
        json.error?.message ??
        json.message ??
        `Request failed (${res.status})`,
      details,
    };
  } catch {
    return {
      code: "API_ERROR",
      message: `Request failed with status ${res.status}`,
      details: [],
    };
  }
}

async function refreshOnce(baseUrl: string): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      const refreshToken = getMemoryRefreshToken();
      if (!refreshToken) {
        clearMemoryTokens();
        hooks.onCleared?.();
        return null;
      }
      try {
        const res = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          clearMemoryTokens();
          hooks.onCleared?.();
          return null;
        }
        const data = (await res.json()) as LoginResponseDto;
        setMemoryTokens(data.accessToken, data.refreshToken);
        hooks.onRefreshed?.(data.user);
        return data.accessToken;
      } catch {
        clearMemoryTokens();
        hooks.onCleared?.();
        return null;
      }
    })().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

export async function webApiRequest<T>(
  path: string,
  options: {
    readonly method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    readonly body?: unknown;
    readonly auth?: boolean;
    readonly responseType?: "json" | "text" | "blob";
    readonly isRetry?: boolean;
  } = {},
): Promise<T> {
  const baseUrl = resolveWebApiBaseUrl();
  const requireAuth = options.auth !== false;
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { "Content-Type": "application/json" };
  if (requireAuth) {
    const token = getMemoryAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      ...(options.body !== undefined
        ? { body: isFormData ? options.body : JSON.stringify(options.body) }
        : {}),
    });
  } catch {
    throw new ApiHttpError(
      0,
      "NETWORK_ERROR",
      "Unable to reach Hello Campus backend server.",
    );
  }

  if (res.status === 401 && requireAuth && !options.isRetry) {
    const nextToken = await refreshOnce(baseUrl);
    if (!nextToken) {
      throw new ApiHttpError(
        401,
        "UNAUTHORIZED",
        "Session expired. Please sign in again.",
      );
    }
    return webApiRequest<T>(path, { ...options, isRetry: true });
  }

  if (!res.ok) {
    const err = await parseError(res);
    if (res.status === 403 && err.code === "PASSWORD_CHANGE_REQUIRED") {
      hooks.onPasswordChangeRequired?.();
    }
    throw new ApiHttpError(res.status, err.code, err.message, err.details);
  }

  if (res.status === 204) return undefined as T;
  if (options.responseType === "text") return (await res.text()) as T;
  if (options.responseType === "blob") return (await res.blob()) as T;
  return (await res.json()) as T;
}
