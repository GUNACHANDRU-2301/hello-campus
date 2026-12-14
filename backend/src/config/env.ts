import path from 'node:path';

import dotenv from 'dotenv';
import { z } from 'zod';

import { type FcmEnvConfig, parseFcmEnv } from './fcmEnv';

export type NodeEnv = 'development' | 'test' | 'production';
export type StorageProviderKind = 'local' | 'r2';

const WEAK_SECRET_MARKERS = [
  'change-me',
  'placeholder',
  'example',
  'dev-',
  'test-secret',
  'minimum-32',
];

function isWeakProductionSecret(secret: string): boolean {
  const lower = secret.toLowerCase();
  if (WEAK_SECRET_MARKERS.some((marker) => lower.includes(marker))) return true;
  return new Set(secret).size < 10;
}

function isValidHttpsUrl(raw: string, requireNoPath = false): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
    if (requireNoPath && parsed.pathname !== '/' && parsed.pathname !== '') return false;
    return true;
  } catch {
    return false;
  }
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().trim().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    DIRECT_URL: z.string().min(1).optional(),
    CORS_ORIGINS: z.string().default(''),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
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
    REFRESH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(60),
    STORAGE_PROVIDER: z.enum(['local', 'r2']).default('local'),
    UPLOAD_DIR: z.string().trim().min(1).default('./uploads'),
    MAX_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(50 * 1024 * 1024)
      .default(10 * 1024 * 1024),
    R2_BUCKET: z.string().trim().optional(),
    R2_ENDPOINT: z.string().trim().optional(),
    R2_ACCESS_KEY_ID: z.string().trim().optional(),
    R2_SECRET_ACCESS_KEY: z.string().trim().optional(),
    R2_REGION: z.string().trim().default('auto'),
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
    if (val.NODE_ENV === 'production') {
      if (isWeakProductionSecret(val.JWT_ACCESS_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be a strong non-placeholder secret in production',
        });
      }
      if (isWeakProductionSecret(val.JWT_REFRESH_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET must be a strong non-placeholder secret in production',
        });
      }
      if (origins.includes('*')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGINS'],
          message: 'Wildcard "*" CORS origin is forbidden in production',
        });
      }
      for (const origin of origins) {
        if (origin !== '*' && !isValidHttpsUrl(origin, true)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CORS_ORIGINS'],
            message: 'Production CORS_ORIGINS entries must be exact https:// origins',
          });
          break;
        }
      }
    }
    if (val.STORAGE_PROVIDER === 'r2') {
      if (!val.R2_BUCKET || !val.R2_ACCESS_KEY_ID || !val.R2_SECRET_ACCESS_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STORAGE_PROVIDER'],
          message:
            'R2_BUCKET, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY are required for r2 storage',
        });
      }
      if (!val.R2_ENDPOINT || !isValidHttpsUrl(val.R2_ENDPOINT)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['R2_ENDPOINT'],
          message: 'R2_ENDPOINT must be a valid https:// endpoint URL for r2 storage',
        });
      }
    }
  });

export interface AppEnv {
  readonly nodeEnv: NodeEnv;
  readonly host?: string;
  readonly port: number;
  readonly logLevel: string;
  readonly databaseUrl: string;
  readonly directUrl?: string;
  readonly corsOrigins: readonly string[];
  readonly trustProxy?: number;
  readonly jwtAccessSecret: string;
  readonly jwtRefreshSecret: string;
  readonly jwtAccessTtl: string;
  readonly jwtRefreshTtlDays: number;
  readonly rateLimitWindowMs: number;
  readonly rateLimitMaxRequests: number;
  readonly authRateLimitMaxRequests: number;
  readonly refreshRateLimitMaxRequests?: number;
  readonly storageProvider?: StorageProviderKind;
  readonly uploadDir: string;
  readonly maxUploadBytes: number;
  readonly r2?: {
    readonly bucket: string;
    readonly endpoint: string;
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
    readonly region: string;
  };
  readonly fcm?: FcmEnvConfig;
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
  const fcm = parseFcmEnv(source);
  const d = parsed.data;
  const corsOrigins = d.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv: d.NODE_ENV,
    host: d.HOST,
    port: d.PORT,
    logLevel: d.NODE_ENV === 'test' && !source.LOG_LEVEL ? 'silent' : d.LOG_LEVEL,
    databaseUrl: d.DATABASE_URL,
    directUrl: d.DIRECT_URL,
    corsOrigins,
    trustProxy: d.TRUST_PROXY,
    jwtAccessSecret: d.JWT_ACCESS_SECRET,
    jwtRefreshSecret: d.JWT_REFRESH_SECRET,
    jwtAccessTtl: d.JWT_ACCESS_TTL,
    jwtRefreshTtlDays: d.JWT_REFRESH_TTL_DAYS,
    rateLimitWindowMs: d.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: d.RATE_LIMIT_MAX_REQUESTS,
    authRateLimitMaxRequests: d.AUTH_RATE_LIMIT_MAX_REQUESTS,
    refreshRateLimitMaxRequests: d.REFRESH_RATE_LIMIT_MAX_REQUESTS,
    storageProvider: d.STORAGE_PROVIDER,
    uploadDir: path.resolve(d.UPLOAD_DIR),
    maxUploadBytes: d.MAX_UPLOAD_BYTES,
    ...(d.STORAGE_PROVIDER === 'r2'
      ? {
          r2: {
            bucket: d.R2_BUCKET!,
            endpoint: d.R2_ENDPOINT!.replace(/\/+$/, ''),
            accessKeyId: d.R2_ACCESS_KEY_ID!,
            secretAccessKey: d.R2_SECRET_ACCESS_KEY!,
            region: d.R2_REGION || 'auto',
          },
        }
      : {}),
    fcm,
  };
}

/** Loads `.env.<NODE_ENV>` (if present) followed by `.env` without overriding explicit shell vars. */
export function loadEnvFiles(cwd: string = process.cwd()): void {
  const nodeEnv = process.env.NODE_ENV || 'development';
  dotenv.config({ path: path.join(cwd, `.env.${nodeEnv}`) });
  dotenv.config({ path: path.join(cwd, '.env') });
}
