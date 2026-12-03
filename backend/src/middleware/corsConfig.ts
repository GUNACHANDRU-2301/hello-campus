import cors from 'cors';

import type { AppEnv } from '../config/env';
import { ForbiddenError } from '../errors/AppError';

/** Builds strict CORS middleware; native mobile clients without Origin remain permitted. */
export function createCorsMiddleware(env: Pick<AppEnv, 'corsOrigins' | 'nodeEnv'>) {
  const allowedSet = new Set(env.corsOrigins);

  return cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedSet.has(origin)) {
        callback(null, true);
        return;
      }
      if (env.nodeEnv !== 'production' && env.corsOrigins.length === 0) {
        callback(null, true);
        return;
      }
      callback(new ForbiddenError(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });
}
