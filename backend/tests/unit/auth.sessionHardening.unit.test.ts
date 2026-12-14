import { ForbiddenError, UnauthorizedError } from '../../src/errors/AppError';
import { createAuthService } from '../../src/modules/auth/auth.service';
import { createRateLimiters } from '../../src/middleware/rateLimiter';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';

function createStubAuthRepo(
  atomicImpl: NonNullable<AuthRepository['rotateRefreshTokenAtomically']>
): AuthRepository {
  return {
    findUserByEmail: jest.fn(),
    findUserByIdentifierCode: jest.fn(),
    findUserById: jest.fn(),
    updateLastLogin: jest.fn(),
    recordFailedLoginAttempt: jest.fn(),
    resetFailedLoginAttempts: jest.fn(),
    createRefreshToken: jest.fn(),
    findRefreshTokenByHash: jest.fn(),
    rotateRefreshToken: jest.fn(),
    rotateRefreshTokenAtomically: atomicImpl,
    revokeTokenById: jest.fn(),
    revokeTokenFamily: jest.fn(),
    revokeAllUserSessionsAndUpdatePassword: jest.fn(),
    revokeAllUserTokens: jest.fn(),
    recordAudit: jest.fn(),
  };
}

const ENV_STUB = {
  jwtAccessSecret: 'unit-test-access-secret-minimum-32-chars',
  jwtAccessTtl: '15m',
  jwtRefreshTtlDays: 7,
};

describe('AuthService Atomic Refresh & Rate Limiter Separation (Unit)', () => {
  it('maps atomic refresh statuses cleanly to UnauthorizedError and ForbiddenError', async () => {
    const expiredRepo = createStubAuthRepo(() =>
      Promise.resolve({
        status: 'EXPIRED',
        stored: {
          id: 't1',
          userId: 'u1',
          familyId: 'f1',
          tokenHash: 'h1',
          replacedById: null,
          expiresAt: new Date(0),
          revokedAt: new Date(),
          deviceLabel: null,
        },
      })
    );
    await expect(
      createAuthService(expiredRepo, ENV_STUB).refresh({ refreshToken: 'raw-expired-token-1234' })
    ).rejects.toThrow(UnauthorizedError);

    const inactiveRepo = createStubAuthRepo(() =>
      Promise.resolve({
        status: 'USER_INACTIVE',
        stored: {
          id: 't2',
          userId: 'u2',
          familyId: 'f2',
          tokenHash: 'h2',
          replacedById: null,
          expiresAt: new Date(Date.now() + 60_000),
          revokedAt: new Date(),
          deviceLabel: null,
        },
      })
    );
    await expect(
      createAuthService(inactiveRepo, ENV_STUB).refresh({ refreshToken: 'raw-disabled-token-1234' })
    ).rejects.toThrow(ForbiddenError);
  });

  it('builds distinct globalLimiter, authLimiter, and refreshLimiter instances', () => {
    const limiters = createRateLimiters({
      rateLimitWindowMs: 60_000,
      rateLimitMaxRequests: 300,
      authRateLimitMaxRequests: 15,
      refreshRateLimitMaxRequests: 90,
    });
    expect(typeof limiters.globalLimiter).toBe('function');
    expect(typeof limiters.authLimiter).toBe('function');
    expect(typeof limiters.refreshLimiter).toBe('function');
    expect(limiters.refreshLimiter).not.toBe(limiters.authLimiter);
  });
});
