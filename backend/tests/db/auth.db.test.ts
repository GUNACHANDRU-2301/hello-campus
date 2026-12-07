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
import { hashPassword } from '../../src/lib/crypto';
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

describe('PostgreSQL Prisma DB Integration Tests (B2)', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const createdUserIds: string[] = [];
  const createdRoleCodes: string[] = [];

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
      if (createdRoleCodes.length > 0) {
        await prisma.role.deleteMany({ where: { code: { in: createdRoleCodes } } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  }, 30_000);

  it('verifies /ready, login, hashed refresh rotation, replay revocation, logout, and RBAC on real DB', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const adminEmail = `db-admin-${suffix}@campus.edu`;
    const studentEmail = `db-student-${suffix}@campus.edu`;

    const seeded = await seedRbacAndSuperAdmin(prisma, {
      email: adminEmail,
      password: 'SeedSuperAdmin!Password123',
      fullName: 'DB Integration Super Admin',
    });
    if (seeded.superAdminId) createdUserIds.push(seeded.superAdminId);

    const studentRole = await prisma.role.findUniqueOrThrow({ where: { code: 'STUDENT' } });
    const studentUser = await prisma.user.create({
      data: {
        email: studentEmail,
        fullName: 'DB Integration Student',
        passwordHash: await hashPassword('StudentPass!123'),
      },
    });
    createdUserIds.push(studentUser.id);
    await prisma.userRoleAssignment.create({
      data: { userId: studentUser.id, roleId: studentRole.id, scopeType: 'CAMPUS', scopeId: '' },
    });

    const env: AppEnv = {
      nodeEnv: 'test',
      port: 4002,
      logLevel: 'silent',
      databaseUrl: testDbUrl,
      corsOrigins: ['http://localhost:8081'],
      jwtAccessSecret: 'db-integration-access-secret-minimum-32-chars',
      jwtRefreshSecret: 'db-integration-refresh-secret-minimum-32-chars',
      jwtAccessTtl: '15m',
      jwtRefreshTtlDays: 7,
      rateLimitWindowMs: 60_000,
      rateLimitMaxRequests: 200,
      authRateLimitMaxRequests: 50,
      uploadDir: path.join(os.tmpdir(), 'hello-campus-auth-db-uploads'),
      maxUploadBytes: 10 * 1024 * 1024,
    };

    const app = createApp({
      env,
      healthRepo: createHealthRepository(prisma),
      authRepo: createAuthRepository(prisma),
      rolesRepo: createRolesRepository(prisma),
    });

    await request(app).get('/ready').expect(200);

    // 1. Login with real Postgres user + hashed refresh token storage
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: studentEmail, password: 'StudentPass!123', role: 'SUPER_ADMIN' })
      .expect(200);
    expect(loginRes.body.user.roles).toEqual(['STUDENT']);
    const rt1 = loginRes.body.refreshToken as string;

    const dbTokenCount = await prisma.refreshToken.count({ where: { userId: studentUser.id } });
    expect(dbTokenCount).toBe(1);
    const storedRawMatch = await prisma.refreshToken.findFirst({ where: { tokenHash: rt1 } });
    expect(storedRawMatch).toBeNull();

    // 2. Refresh rotation & replay revocation
    const rotRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt1 })
      .expect(200);
    const rt2 = rotRes.body.refreshToken as string;
    expect(rt2).not.toBe(rt1);

    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 }).expect(401);
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt2 }).expect(401);

    // 3. Fresh login + logout revokes new family
    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: studentEmail, password: 'StudentPass!123' })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${login2.body.accessToken as string}`)
      .send({ refreshToken: login2.body.refreshToken })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login2.body.refreshToken })
      .expect(401);

    // 4. RBAC against real DB: Student spoof blocked (403); Super Admin creates & assigns role
    await request(app)
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${login2.body.accessToken as string}`)
      .set('X-User-Role', 'SUPER_ADMIN')
      .send({ code: `WARDEN_${suffix}`, displayName: 'Warden', permissionCodes: ['auth:self'] })
      .expect(403);

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: 'SeedSuperAdmin!Password123' })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${adminLogin.body.accessToken as string}`)
      .send({
        currentPassword: 'SeedSuperAdmin!Password123',
        newPassword: 'SeedSuperAdmin!Rotated123',
      })
      .expect(200);
    const adminRotated = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: adminEmail, password: 'SeedSuperAdmin!Rotated123' })
      .expect(200);
    const roleCode = `WARDEN_${suffix}`.toUpperCase();
    createdRoleCodes.push(roleCode);

    await request(app)
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${adminRotated.body.accessToken as string}`)
      .send({ code: roleCode, displayName: 'Test DB Warden', permissionCodes: ['auth:self'] })
      .expect(201);

    await request(app)
      .post('/api/v1/roles/assign')
      .set('Authorization', `Bearer ${adminRotated.body.accessToken as string}`)
      .send({ targetUserId: studentUser.id, roleCode, scopeType: 'HOSTEL', scopeId: 'H1' })
      .expect(200);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login2.body.accessToken as string}`)
      .set('X-User-Id', seeded.superAdminId ?? '')
      .set('X-User-Role', 'SUPER_ADMIN')
      .expect(200);
    expect(meRes.body.user.id).toBe(studentUser.id);
    expect(meRes.body.user.roles).toEqual(expect.arrayContaining(['STUDENT', roleCode]));
  }, 60_000);
});
