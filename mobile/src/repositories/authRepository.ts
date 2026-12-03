import type { AuthRepository, AuthSession, ChangePasswordInput } from './types';

export class BackendNotConnectedError extends Error {
  readonly code = 'SERVER_NOT_CONNECTED' as const;

  constructor(
    message = 'Server not connected. Backend authentication service is not configured yet.'
  ) {
    super(message);
    this.name = 'BackendNotConnectedError';
  }
}

/**
 * Default AuthRepository implementation used before the backend API is wired.
 * Never fakes a successful login or password change; always surfaces Server not connected.
 */
export const defaultAuthRepository: AuthRepository = {
  async login(_identifier: string, _password: string): Promise<AuthSession> {
    throw new BackendNotConnectedError();
  },
  async logout(): Promise<void> {
    return Promise.resolve();
  },
  async getCurrentSession(): Promise<AuthSession | null> {
    return null;
  },
  supportsPasswordReset(): boolean {
    return false;
  },
  async changePassword(_input: ChangePasswordInput): Promise<void> {
    throw new BackendNotConnectedError();
  },
};
