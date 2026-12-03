import path from 'node:path';

import dotenv from 'dotenv';
import { z } from 'zod';

export type NodeEnv = 'development' | 'test' | 'production';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    DIRECT_URL: z.string().min(1).optional(),
    CORS_ORIGINS: z.string().default(''),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    JWT_ACCESS_TTL: z.string().min(2).default('15m'),
    JWT_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .default(15 * 60 * 1000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(300),
    AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(15),
    UPLOAD_DIR: z.string().trim().min(1).default('./uploads'),
    MAX_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(50 * 1024 * 1024)
      .default(10 * 1024 * 1024),
  })
  .superRefine((val, ctx) => {
    if (val.JWT_ACCESS_SECRET === val.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET',
      });
    }
    const origins = val.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (val.NODE_ENV === 'production' && origins.includes('*')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGINS'],
        message: 'Wildcard "*" CORS origin is forbidden in production',
      });
    }
  });

export interface AppEnv {
  readonly nodeEnv: NodeEnv;
  readonly port: number;
  readonly logLevel: string;
  readonly databaseUrl: string;
  readonly directUrl?: string;
  readonly corsOrigins: readonly string[];
  readonly jwtAccessSecret: string;
  readonly jwtRefreshSecret: string;
  readonly jwtAccessTtl: string;
  readonly jwtRefreshTtlDays: number;
  readonly rateLimitWindowMs: number;
  readonly rateLimitMaxRequests: number;
  readonly authRateLimitMaxRequests: number;
  readonly uploadDir: string;
  readonly maxUploadBytes: number;
}

/** Parses and validates environment variables; throws descriptive Zod error on boot if invalid. */
export function parseEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  const d = parsed.data;
  const corsOrigins = d.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv: d.NODE_ENV,
    port: d.PORT,
    logLevel: d.NODE_ENV === 'test' && !source.LOG_LEVEL ? 'silent' : d.LOG_LEVEL,
    databaseUrl: d.DATABASE_URL,
    directUrl: d.DIRECT_URL,
    corsOrigins,
    jwtAccessSecret: d.JWT_ACCESS_SECRET,
    jwtRefreshSecret: d.JWT_REFRESH_SECRET,
    jwtAccessTtl: d.JWT_ACCESS_TTL,
    jwtRefreshTtlDays: d.JWT_REFRESH_TTL_DAYS,
    rateLimitWindowMs: d.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: d.RATE_LIMIT_MAX_REQUESTS,
    authRateLimitMaxRequests: d.AUTH_RATE_LIMIT_MAX_REQUESTS,
    uploadDir: path.resolve(d.UPLOAD_DIR),
    maxUploadBytes: d.MAX_UPLOAD_BYTES,
  };
}

/** Loads `.env.<NODE_ENV>` (if present) followed by `.env` without overriding explicit shell vars. */
export function loadEnvFiles(cwd: string = process.cwd()): void {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const envSpecific = path.join(cwd, `.env.${nodeEnv}`);
  const baseEnv = path.join(cwd, '.env');
  dotenv.config({ path: envSpecific });
  dotenv.config({ path: baseEnv });
}
