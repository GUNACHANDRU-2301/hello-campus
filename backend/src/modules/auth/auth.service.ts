import type { AppEnv } from '../../config/env';
import { ForbiddenError, TooManyRequestsError, UnauthorizedError } from '../../errors/AppError';
import {
  generateOpaqueToken,
  generateUuid,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from '../../lib/crypto';
import { signAccessToken } from '../../lib/jwt';
import {
  ACCOUNT_LOCKOUT_DURATION_MS,
  assertNewPasswordAllowed,
  MAX_FAILED_LOGIN_ATTEMPTS,
  normalizeLoginIdentifier,
} from './auth.policy';
import type { AuthRepository } from './auth.repository';
import type { ChangePasswordInput, LoginInput, LogoutInput, RefreshInput } from './auth.schema';
import type { AuthenticatedUser, AuthTokenPairResponse } from './auth.types';

function computeRefreshExpiry(ttlDays: number): Date {
  return new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
}

function toPublicUserDto(user: AuthenticatedUser): AuthTokenPairResponse['user'] {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    ...(user.department ? { department: user.department } : {}),
    ...(user.classOrSection ? { classOrSection: user.classOrSection } : {}),
    ...(user.rollOrStaffId ? { rollOrStaffId: user.rollOrStaffId } : {}),
    roles: user.roles,
    permissions: user.permissions,
    mustRotatePassword: user.mustRotatePassword,
    assignments: user.assignments,
  };
}

function buildAuthResponse(
  user: AuthenticatedUser,
  accessToken: string,
  refreshToken: string,
  expiresIn: string
): AuthTokenPairResponse {
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn,
    user: toPublicUserDto(user),
  };
}

export interface AuthService {
  login(input: LoginInput, requestId?: string): Promise<AuthTokenPairResponse>;
  refresh(input: RefreshInput, requestId?: string): Promise<AuthTokenPairResponse>;
  logout(actorUserId: string, input: LogoutInput, requestId?: string): Promise<void>;
  changePassword(
    actorUserId: string,
    input: ChangePasswordInput,
    requestId?: string
  ): Promise<void>;
  getMe(actorUserId: string): Promise<AuthTokenPairResponse['user']>;
}

/** Handles password login, hashed refresh-token rotation with replay detection, logout, and password updates. */
export function createAuthService(
  repo: AuthRepository,
  env: Pick<AppEnv, 'jwtAccessSecret' | 'jwtAccessTtl' | 'jwtRefreshTtlDays'>
): AuthService {
  return {
    async login(input, requestId) {
      const { normalized, isEmail } = normalizeLoginIdentifier(input);
      const user = isEmail
        ? await repo.findUserByEmail(normalized)
        : await repo.findUserByIdentifierCode(normalized);
      if (!user) {
        throw new UnauthorizedError('Invalid credentials');
      }

      if (!user.isActive) {
        throw new ForbiddenError('Account is disabled. Contact campus administration');
      }

      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        await repo.recordAudit({
          actorUserId: user.id,
          action: 'LOGIN_LOCKED',
          targetType: 'User',
          targetId: user.id,
          requestId,
        });
        throw new TooManyRequestsError(
          'Too many failed login attempts. Account is temporarily locked.'
        );
      }

      const validPassword = await verifyPassword(user.passwordHash, input.password);
      if (!validPassword) {
        await repo.recordFailedLoginAttempt(
          user.id,
          MAX_FAILED_LOGIN_ATTEMPTS,
          ACCOUNT_LOCKOUT_DURATION_MS
        );
        await repo.recordAudit({
          actorUserId: user.id,
          action: 'LOGIN_FAILED',
          targetType: 'User',
          targetId: user.id,
          requestId,
        });
        throw new UnauthorizedError('Invalid credentials');
      }

      const rawRefresh = generateOpaqueToken();
      const familyId = generateUuid();
      await repo.createRefreshToken({
        id: generateUuid(),
        userId: user.id,
        familyId,
        tokenHash: hashOpaqueToken(rawRefresh),
        expiresAt: computeRefreshExpiry(env.jwtRefreshTtlDays),
        deviceLabel: input.deviceLabel ?? null,
      });
      await repo.updateLastLogin(user.id);
      await repo.recordAudit({
        actorUserId: user.id,
        action: 'LOGIN_SUCCESS',
        targetType: 'User',
        targetId: user.id,
        requestId,
      });

      const accessToken = signAccessToken(
        { userId: user.id, tokenVersion: user.tokenVersion, roles: user.roles },
        env
      );
      return buildAuthResponse(user, accessToken, rawRefresh, env.jwtAccessTtl);
    },

    async refresh(input, requestId) {
      const tokenHash = hashOpaqueToken(input.refreshToken);
      const nextRawRefresh = generateOpaqueToken();
      const nextTokenData = {
        id: generateUuid(),
        tokenHash: hashOpaqueToken(nextRawRefresh),
        expiresAt: computeRefreshExpiry(env.jwtRefreshTtlDays),
      };

      if (repo.rotateRefreshTokenAtomically) {
        const result = await repo.rotateRefreshTokenAtomically({
          tokenHash,
          nextToken: nextTokenData,
          deviceLabel: input.deviceLabel ?? null,
          requestId,
        });

        switch (result.status) {
          case 'NOT_FOUND':
            throw new UnauthorizedError('Invalid refresh token');
          case 'REUSE_DETECTED':
            throw new UnauthorizedError('Refresh token reuse detected. Session family revoked');
          case 'EXPIRED':
            throw new UnauthorizedError('Refresh token expired');
          case 'USER_INACTIVE':
            throw new ForbiddenError('Account is inactive or unavailable');
          case 'ROTATED': {
            const accessToken = signAccessToken(
              {
                userId: result.user.id,
                tokenVersion: result.user.tokenVersion,
                roles: result.user.roles,
              },
              env
            );
            return buildAuthResponse(result.user, accessToken, nextRawRefresh, env.jwtAccessTtl);
          }
        }
      }

      const stored = await repo.findRefreshTokenByHash(tokenHash);
      if (!stored) {
        throw new UnauthorizedError('Invalid refresh token');
      }

      if (stored.revokedAt !== null || stored.replacedById !== null) {
        // Reuse of a rotated/revoked token indicates potential theft: revoke entire token family.
        await repo.revokeTokenFamily(stored.familyId);
        await repo.recordAudit({
          actorUserId: stored.userId,
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          targetType: 'RefreshTokenFamily',
          targetId: stored.familyId,
          requestId,
        });
        throw new UnauthorizedError('Refresh token reuse detected. Session family revoked');
      }

      if (stored.expiresAt.getTime() <= Date.now()) {
        await repo.revokeTokenById(stored.id);
        throw new UnauthorizedError('Refresh token expired');
      }

      const user = await repo.findUserById(stored.userId);
      if (!user || !user.isActive) {
        await repo.revokeTokenFamily(stored.familyId);
        throw new ForbiddenError('Account is inactive or unavailable');
      }

      await repo.rotateRefreshToken(stored.id, {
        ...nextTokenData,
        userId: user.id,
        familyId: stored.familyId,
        deviceLabel: input.deviceLabel ?? stored.deviceLabel,
      });

      const accessToken = signAccessToken(
        { userId: user.id, tokenVersion: user.tokenVersion, roles: user.roles },
        env
      );
      return buildAuthResponse(user, accessToken, nextRawRefresh, env.jwtAccessTtl);
    },

    async logout(actorUserId, input, requestId) {
      if (input.allDevices) {
        await repo.revokeAllUserTokens(actorUserId);
      } else if (input.refreshToken) {
        const stored = await repo.findRefreshTokenByHash(hashOpaqueToken(input.refreshToken));
        if (stored && stored.userId === actorUserId) {
          await repo.revokeTokenFamily(stored.familyId);
        }
      }
      await repo.recordAudit({
        actorUserId,
        action: 'LOGOUT',
        targetType: 'User',
        targetId: actorUserId,
        requestId,
        metadata: { allDevices: Boolean(input.allDevices) },
      });
    },

    async changePassword(actorUserId, input, requestId) {
      const user = await repo.findUserById(actorUserId);
      if (!user || !user.isActive) {
        throw new UnauthorizedError('Authenticated user unavailable');
      }

      assertNewPasswordAllowed({
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        studentDateOfBirth: user.studentDateOfBirth,
      });

      const matches = await verifyPassword(user.passwordHash, input.currentPassword);
      if (!matches) {
        throw new UnauthorizedError('Current password is incorrect');
      }

      const newHash = await hashPassword(input.newPassword);
      await repo.revokeAllUserSessionsAndUpdatePassword(actorUserId, newHash);
      await repo.recordAudit({
        actorUserId,
        action: 'PASSWORD_CHANGED',
        targetType: 'User',
        targetId: actorUserId,
        requestId,
      });
    },

    async getMe(actorUserId) {
      const user = await repo.findUserById(actorUserId);
      if (!user || !user.isActive) {
        throw new UnauthorizedError('Authenticated user unavailable');
      }
      return toPublicUserDto(user);
    },
  };
}
