import crypto from 'node:crypto';

import argon2 from 'argon2';

/** Hashes plain passwords using Argon2id with explicit memory/time hardness defaults. */
export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

/** Verifies a plain password candidate against an Argon2id hash. */
export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

/** Generates a URL-safe high-entropy opaque refresh token. */
export function generateOpaqueToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

/** Computes deterministic SHA-256 hex digest so raw refresh tokens are never persisted in DB. */
export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateUuid(): string {
  return crypto.randomUUID();
}
