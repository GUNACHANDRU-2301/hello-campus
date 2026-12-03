import jwt from 'jsonwebtoken';

import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from '../../src/lib/crypto';
import { signAccessToken, verifyAccessToken } from '../../src/lib/jwt';

const ENV = {
  jwtAccessSecret: 'unit-test-access-secret-at-least-32-chars',
  jwtAccessTtl: '15m',
};

describe('crypto & jwt helpers', () => {
  it('hashes passwords with argon2id and verifies accurately', async () => {
    const hash = await hashPassword('CampusSecret!123');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(verifyPassword(hash, 'CampusSecret!123')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'WrongPassword!123')).resolves.toBe(false);
    await expect(verifyPassword('not-a-valid-hash', 'CampusSecret!123')).resolves.toBe(false);
  });

  it('hashes opaque refresh tokens deterministically via SHA-256', () => {
    const raw = generateOpaqueToken();
    const hashA = hashOpaqueToken(raw);
    const hashB = hashOpaqueToken(raw);
    expect(raw.length).toBeGreaterThanOrEqual(40);
    expect(hashA).toHaveLength(64);
    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(raw);
  });

  it('signs and verifies access JWTs and rejects forged or tampered tokens', () => {
    const token = signAccessToken({ userId: 'u-123', tokenVersion: 2, roles: ['STUDENT'] }, ENV);
    const claims = verifyAccessToken(token, ENV);
    expect(claims.sub).toBe('u-123');
    expect(claims.tokenVersion).toBe(2);
    expect(claims.roles).toEqual(['STUDENT']);

    const forged = jwt.sign(
      { sub: 'u-123', tokenVersion: 2, roles: ['SUPER_ADMIN'] },
      'attacker-secret-different-32-characters-long',
      { algorithm: 'HS256' }
    );
    expect(() => verifyAccessToken(forged, ENV)).toThrow(/Invalid or expired access token/);
  });
});
