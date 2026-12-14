import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { createApp } from '../../src/app';
import { assertSafeTestDatabaseUrl } from '../../src/config/dbGuard';
import type { AppEnv } from '../../src/config/env';
import { hashOpaqueToken, hashPassword } from '../../src/lib/crypto';
import { createAuthRepository } from '../../src/modules/auth/auth.repository';
import { createHealthRepository } from '../../src/modules/health/health.repository';
import { createRolesRepository } from '../../src/modules/roles/roles.repository';

function loadSafeTestUrl(): string {
  const cwd = process.cwd();
  const devEnvPath = path.join(cwd, '.env');
  const testEnvPath = path.join(cwd, '.env.test');

  const devParsed = fs.existsSync(devEnvPath) ? dotenv.parse(fs.readFileSync(devEnvPath)) : {};
  if (fs.existsSync(testEnvPath)) {
    dotenv.config({ path: testEnvPath, override: true });
  }
  return assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL,
    process.env.DATABASE_URL ?? devParsed.DATABASE_URL
  );
}

describe('PostgreSQL Atomic Refresh Token Concurrency & Revocation (DB)', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    if (prisma) {
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  }, 30_000);

  it('prevents concurrent refresh races via PostgreSQL advisory lock and revokes on password change', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const email = `db-concurrency-${suffix}@campus.edu`;

    const seeded = await seedRbacAndSuperAdmin(prisma, {
      email: `db-seed-${suffix}@campus.edu`,
      password: 'SeedSuperAdmin!Password123',
      fullName: 'DB Seed Admin',
    });
    if (seeded.superAdminId) createdUserIds.push(seeded.superAdminId);

    const studentRole = await prisma.role.findUniqueOrThrow({ where: { code: 'STUDENT' } });
    const user = await prisma.user.create({
      data: {
        email,
        fullName: 'Concurrency Student',
        passwordHash: await hashPassword('InitialPass!123'),
      },
    });
    createdUserIds.push(user.id);
    await prisma.userRoleAssignment.create({
      data: { userId: user.id, roleId: studentRole.id, scopeType: 'CAMPUS', scopeId: '' },
    });

    const env: AppEnv = {
      nodeEnv: 'test',
      port: 4003,
      logLevel: 'silent',
      databaseUrl: testDbUrl,
      corsOrigins: ['http://localhost:8081'],
      jwtAccessSecret: 'db-concurrency-access-secret-minimum-32-chars',
      jwtRefreshSecret: 'db-concurrency-refresh-secret-minimum-32-chars',
      jwtAccessTtl: '15m',
      jwtRefreshTtlDays: 7,
      rateLimitWindowMs: 60_000,
      rateLimitMaxRequests: 200,
      authRateLimitMaxRequests: 50,
      refreshRateLimitMaxRequests: 50,
      uploadDir: path.join(os.tmpdir(), 'hello-campus-concurrency-db-uploads'),
      maxUploadBytes: 10 * 1024 * 1024,
    };

    const app = createApp({
      env,
      healthRepo: createHealthRepository(prisma),
      authRepo: createAuthRepository(prisma),
      rolesRepo: createRolesRepository(prisma),
    });

    const login1 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'InitialPass!123' })
      .expect(200);
    const rt1 = login1.body.refreshToken as string;

    const [resA, resB] = await Promise.all([
      request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 }),
      request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 }),
    ]);

    expect([resA.status, resB.status].sort((a, b) => a - b)).toEqual([200, 401]);
    const winner = resA.status === 200 ? resA : resB;

    const rt1Row = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashOpaqueToken(rt1) },
    });
    expect(rt1Row.replacedById).not.toBeNull();
    expect(rt1Row.revokedAt).not.toBeNull();

    // Only one successor row created, and the concurrent replay revoked its family + recorded audit.
    const familyRows = await prisma.refreshToken.findMany({ where: { familyId: rt1Row.familyId } });
    expect(familyRows).toHaveLength(2);
    expect(familyRows.every((row) => row.revokedAt !== null)).toBe(true);

    const reuseAudit = await prisma.authAuditLog.findFirst({
      where: { actorUserId: user.id, action: 'REFRESH_TOKEN_REUSE_DETECTED' },
    });
    expect(reuseAudit).not.toBeNull();
    await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: winner.body.refreshToken })
      .expect(401);

    // Concurrent change-password & refresh leaves no surviving valid session for the old password.
    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'InitialPass!123' })
      .expect(200);
    const [pwRes, raceRefreshRes] = await Promise.all([
      request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${login2.body.accessToken as string}`)
        .send({ currentPassword: 'InitialPass!123', newPassword: 'RotatedPass!456' }),
      request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: login2.body.refreshToken }),
    ]);
    expect(pwRes.status).toBe(200);
    if (raceRefreshRes.status === 200) {
      await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${raceRefreshRes.body.accessToken as string}`)
        .expect(401);
    }
  }, 60_000);
});
