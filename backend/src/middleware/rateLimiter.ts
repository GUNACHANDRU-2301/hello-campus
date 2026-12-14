import { createHash } from 'node:crypto';

import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';

import type { AppEnv } from '../config/env';
import { verifyAccessToken } from '../lib/jwt';

function rateLimitMessage(req: Request) {
  return {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many requests, please try again later',
      requestId: req.requestId ?? 'unknown',
    },
  };
}

function resolveRefreshTokenBucketKey(req: Request): string {
  const clientIp = req.ip || 'unknown';
  const body = req.body as { readonly refreshToken?: unknown } | undefined;
  const rawToken = typeof body?.refreshToken === 'string' ? body.refreshToken.trim() : '';
  if (!rawToken) return `${clientIp}:anonymous`;
  const digest = createHash('sha256').update(rawToken).digest('hex').slice(0, 16);
  return `${clientIp}:${digest}`;
}

function resolveGlobalBucketKey(req: Request, jwtAccessSecret?: string): string {
  const clientIp = req.ip || 'unknown';
  const header = req.headers.authorization;
  if (jwtAccessSecret && typeof header === 'string' && header.startsWith('Bearer ')) {
    const rawToken = header.slice('Bearer '.length).trim();
    if (rawToken) {
      try {
        const claims = verifyAccessToken(rawToken, { jwtAccessSecret });
        return `uid:${claims.sub}`;
      } catch {
        // Forged or expired bearer tokens fall back strictly to shared client IP throttling.
      }
    }
  }
  return `ip:${clientIp}`;
}

/** Creates baseline API, login/password-change, and campus-NAT-aware refresh rate-limiting middlewares. */
export function createRateLimiters(
  env: Pick<
    AppEnv,
    | 'rateLimitWindowMs'
    | 'rateLimitMaxRequests'
    | 'authRateLimitMaxRequests'
    | 'refreshRateLimitMaxRequests'
  > & { readonly jwtAccessSecret?: string }
) {
  const globalLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: env.rateLimitMaxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path === '/health' || req.originalUrl.startsWith('/api/v1/auth/refresh'),
    keyGenerator: (req) => resolveGlobalBucketKey(req, env.jwtAccessSecret),
    handler: (req, res) => {
      res.status(429).json(rateLimitMessage(req));
    },
  });

  const authLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: env.authRateLimitMaxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    handler: (req, res) => {
      res.status(429).json(rateLimitMessage(req));
    },
  });

  const refreshMax =
    env.refreshRateLimitMaxRequests ?? Math.max(env.authRateLimitMaxRequests * 4, 60);

  const perTokenRefreshLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: refreshMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    keyGenerator: resolveRefreshTokenBucketKey,
    handler: (req, res) => {
      res.status(429).json(rateLimitMessage(req));
    },
  });

  const natCeilingRefreshLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: Math.max(refreshMax * 5, 300),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    handler: (req, res) => {
      res.status(429).json(rateLimitMessage(req));
    },
  });

  const failedRefreshIpLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: Math.max(env.authRateLimitMaxRequests * 2, 4),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (req, res) => {
      res.status(429).json(rateLimitMessage(req));
    },
  });

  const refreshLimiter = (req: Request, res: Response, next: NextFunction): void => {
    natCeilingRefreshLimiter(req, res, (err) => {
      if (err) {
        next(err);
        return;
      }
      perTokenRefreshLimiter(req, res, (tokenErr) => {
        if (tokenErr) {
          next(tokenErr);
          return;
        }
        failedRefreshIpLimiter(req, res, next);
      });
    });
  };

  return { globalLimiter, authLimiter, refreshLimiter };
}
