import type { NextFunction, Request, Response } from 'express';

import type { AppEnv } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';
import { verifyAccessToken } from '../lib/jwt';
import type { AuthRepository } from '../modules/auth/auth.repository';

function extractBearerToken(headerValue: string | undefined): string {
  if (!headerValue) {
    throw new UnauthorizedError('Missing Authorization header');
  }
  const [scheme, token] = headerValue.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    throw new UnauthorizedError('Authorization header must use Bearer scheme');
  }
  return token.trim();
}

/**
 * Verifies Bearer JWT, validates active user & tokenVersion against DB,
 * and populates req.authUser from authoritative DB roles/permissions only.
 */
export function createAuthMiddleware(
  repo: Pick<AuthRepository, 'findUserById'>,
  env: Pick<AppEnv, 'jwtAccessSecret'>
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      const claims = verifyAccessToken(token, env);

      const user = await repo.findUserById(claims.sub);
      if (!user) {
        throw new UnauthorizedError('User session no longer exists');
      }
      if (!user.isActive) {
        throw new ForbiddenError('Account is disabled');
      }
      if (user.tokenVersion !== claims.tokenVersion) {
        throw new UnauthorizedError('Session token has been invalidated');
      }

      req.authUser = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        isActive: user.isActive,
        tokenVersion: user.tokenVersion,
        mustRotatePassword: user.mustRotatePassword,
        roles: user.roles,
        permissions: user.permissions,
        assignments: user.assignments,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}
