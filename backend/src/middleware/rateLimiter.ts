import type { Request } from 'express';
import rateLimit from 'express-rate-limit';

import type { AppEnv } from '../config/env';

function rateLimitMessage(req: Request) {
  return {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many requests, please try again later',
      requestId: req.requestId ?? 'unknown',
    },
  };
}

/** Creates baseline API and strict auth brute-force rate-limiting middlewares. */
export function createRateLimiters(
  env: Pick<AppEnv, 'rateLimitWindowMs' | 'rateLimitMaxRequests' | 'authRateLimitMaxRequests'>
) {
  const globalLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: env.rateLimitMaxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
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

  return { globalLimiter, authLimiter };
}
