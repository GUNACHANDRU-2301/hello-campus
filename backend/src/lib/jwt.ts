import jwt, { type SignOptions } from 'jsonwebtoken';

import type { AppEnv } from '../config/env';
import { UnauthorizedError } from '../errors/AppError';
import { generateUuid } from './crypto';

export interface AccessTokenClaims {
  readonly sub: string;
  readonly tokenVersion: number;
  readonly roles: readonly string[];
  readonly jti: string;
}

/** Signs a short-lived HS256 JWT access token with explicit subject & tokenVersion claims. */
export function signAccessToken(
  input: {
    readonly userId: string;
    readonly tokenVersion: number;
    readonly roles: readonly string[];
  },
  env: Pick<AppEnv, 'jwtAccessSecret' | 'jwtAccessTtl'>
): string {
  const payload = {
    sub: input.userId,
    tokenVersion: input.tokenVersion,
    roles: [...input.roles],
    jti: generateUuid(),
  };
  return jwt.sign(payload, env.jwtAccessSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtAccessTtl as SignOptions['expiresIn'],
  });
}

/** Verifies a bearer JWT access token strictly against configured HS256 secret and required claims. */
export function verifyAccessToken(
  token: string,
  env: Pick<AppEnv, 'jwtAccessSecret'>
): AccessTokenClaims {
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret, {
      algorithms: ['HS256'],
    });
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.tokenVersion !== 'number'
    ) {
      throw new UnauthorizedError('Invalid access token claims');
    }
    const rawRoles = (decoded as { roles?: unknown }).roles;
    const roles = Array.isArray(rawRoles)
      ? rawRoles.filter((r): r is string => typeof r === 'string')
      : [];

    return {
      sub: decoded.sub,
      tokenVersion: decoded.tokenVersion,
      roles,
      jti: typeof decoded.jti === 'string' ? decoded.jti : '',
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Invalid or expired access token');
  }
}
