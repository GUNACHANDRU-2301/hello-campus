export class BackendNotConnectedError extends Error {
  readonly code = 'SERVER_NOT_CONNECTED' as const;

  constructor(message = 'Server not connected. Backend service is unreachable or not configured.') {
    super(message);
    this.name = 'BackendNotConnectedError';
  }
}

export class ApiHttpError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiHttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function isUnauthorizedApiError(error: unknown): boolean {
  return error instanceof ApiHttpError && error.statusCode === 401;
}
