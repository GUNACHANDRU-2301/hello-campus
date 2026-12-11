import pino, { type DestinationStream, type Logger } from 'pino';

import type { AppEnv } from '../config/env';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'password',
  '*.password',
  'currentPassword',
  '*.currentPassword',
  'newPassword',
  '*.newPassword',
  'temporaryPassword',
  '*.temporaryPassword',
  'generatedPasswords',
  '*.generatedPasswords',
  'passwordHash',
  '*.passwordHash',
  'dateOfBirth',
  '*.dateOfBirth',
  'refreshToken',
  '*.refreshToken',
  'accessToken',
  '*.accessToken',
  'tokenHash',
  '*.tokenHash',
  'fcmToken',
  '*.fcmToken',
  'deviceToken',
  '*.deviceToken',
  'previousToken',
  '*.previousToken',
  'token',
  '*.token',
  'privateKey',
  '*.privateKey',
  'private_key',
  '*.private_key',
  'firebasePrivateKey',
  '*.firebasePrivateKey',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_SERVICE_ACCOUNT_JSON_BASE64',
];

/** Creates structured Pino logger with sensitive secret & credential redaction enabled. */
export function createLogger(
  env: Pick<AppEnv, 'logLevel' | 'nodeEnv'>,
  destination?: DestinationStream
): Logger {
  const options = {
    level: env.logLevel,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    ...(env.nodeEnv === 'development' && !destination
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:standard' },
          },
        }
      : {}),
  };
  return destination ? pino(options, destination) : pino(options);
}
