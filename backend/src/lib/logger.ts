import pino, { type Logger } from 'pino';

import type { AppEnv } from '../config/env';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.temporaryPassword',
  '*.generatedPasswords',
  '*.passwordHash',
  '*.dateOfBirth',
  '*.refreshToken',
  '*.accessToken',
  '*.tokenHash',
];

/** Creates structured Pino logger with sensitive secret & credential redaction enabled. */
export function createLogger(env: Pick<AppEnv, 'logLevel' | 'nodeEnv'>): Logger {
  return pino({
    level: env.logLevel,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    ...(env.nodeEnv === 'development'
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:standard' },
          },
        }
      : {}),
  });
}
