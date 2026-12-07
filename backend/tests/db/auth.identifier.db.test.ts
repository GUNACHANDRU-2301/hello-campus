import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { createApp } from '../../src/app';
import { MAX_FAILED_LOGIN_ATTEMPTS } from '../../src/modules/auth/auth.policy';
import {
  buildB3TestEnv,
  cleanupB3Records,
  createClass,
  createDept,
  loadSafeTestUrl,
  loginToken,
  provisionAccount,
} from './b3.db.helpers';

describe('Neon PostgreSQL Identifier Login, DOB Passwords, Rotation Guard & DB Lockout', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 100)}`.toUpperCase();
  const cleanupEmails = [`sa-${tag}@campus.edu`, `stu-${tag}@campus.edu`, `fac-${tag}@campus.edu`];
  const cleanupDeptCodes = [`AID-${tag}`];

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    if (!prisma) return;
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  it('enforces global identifier uniqueness, DOB initial password, 403 rotation guard, old-DOB invalidation, and DB lockout', async () => {
    await seedRbacAndSuperAdmin(prisma, {
      email: cleanupEmails[0]!,
      password: 'SeedSuperAdmin!Password123',
      fullName: 'AID Super Admin',
    });

    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const saTok = await loginToken(app, cleanupEmails[0]!, 'SeedSuperAdmin!Password123');
    const dept = await createDept(app, saTok, cleanupDeptCodes[0]!, 'Auth ID Dept');
    const cls = await createClass(app, saTok, dept.id, 'A1', 'Class A1');

    const rollNo = `REG${tag}`.toUpperCase();
    const staffNo = `STF${tag}`.toUpperCase();
    const student = await provisionAccount(app, saTok, {
      accountType: 'STUDENT',
      departmentId: dept.id,
      classId: cls.id,
      rollNumber: `  ${rollNo.toLowerCase()} `,
      dateOfBirth: '2003-11-08',
      email: cleanupEmails[1]!,
      fullName: 'DOB Student',
    });
    const fac = await provisionAccount(app, saTok, {
      accountType: 'FACULTY',
      departmentIds: [dept.id],
      staffId: ` ${staffNo.toLowerCase()} `,
      initials: 'FD',
      email: cleanupEmails[2]!,
      fullName: 'Temp Fac',
      password: 'TempFaculty!2026',
    });

    // Duplicate register number / staff ID rejected case-insensitively across students and faculty
    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${saTok}`)
      .send({
        accountType: 'STUDENT',
        departmentId: dept.id,
        classId: cls.id,
        rollNumber: rollNo.toLowerCase(),
        dateOfBirth: '2003-11-08',
        email: `dup1-${tag}@campus.edu`,
        fullName: 'Dup 1',
      })
      .expect(409);
    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${saTok}`)
      .send({
        accountType: 'FACULTY',
        departmentIds: [dept.id],
        staffId: rollNo.toLowerCase(),
        initials: 'XX',
        email: `dup2-${tag}@campus.edu`,
        fullName: 'Dup Cross Role',
        password: 'TempFaculty!2026',
      })
      .expect(409);

    // Student DOB stored; login via register number (case-insensitive) & DOB DDMMYYYY
    const stuLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: ` ${rollNo.toLowerCase()} `, password: '08112003' })
      .expect(200);
    expect(stuLogin.body.user.mustRotatePassword).toBe(true);
    const stuAccess = stuLogin.body.accessToken as string;
    const stuRefresh = stuLogin.body.refreshToken as string;

    // While mustRotatePassword is true: /me works, domain routes return 403 PASSWORD_CHANGE_REQUIRED
    await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${stuAccess}`)
      .expect(200);
    const blocked = await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', `Bearer ${stuAccess}`)
      .expect(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // DOB pattern rejected on change-password
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${stuAccess}`)
      .send({ currentPassword: '08112003', newPassword: '08112003' })
      .expect(400);

    // Real password rotation succeeds, revokes refresh tokens, invalidates DOB password
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${stuAccess}`)
      .send({ currentPassword: '08112003', newPassword: 'StudentNew!2026' })
      .expect(200);
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: stuRefresh }).expect(401);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: rollNo, password: '08112003' })
      .expect(401);

    // Email & register number both work with new password and clear rotation block
    const stuAfter = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: cleanupEmails[1]!, password: 'StudentNew!2026' })
      .expect(200);
    expect(stuAfter.body.user.mustRotatePassword).toBe(false);
    await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', `Bearer ${stuAfter.body.accessToken as string}`)
      .expect(200);

    // Faculty temporary password login via staffId, logout allowed while rotation pending
    const facLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: staffNo.toLowerCase(), password: 'TempFaculty!2026' })
      .expect(200);
    expect(facLogin.body.user.mustRotatePassword).toBe(true);
    await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${facLogin.body.accessToken as string}`)
      .send({ refreshToken: facLogin.body.refreshToken })
      .expect(200);

    // Lockout stored in DB after 5 failed attempts blocks even valid password (429)
    for (let i = 0; i < MAX_FAILED_LOGIN_ATTEMPTS; i++) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: staffNo, password: 'WrongTempPassword1' })
        .expect(401);
    }
    const dbFac = await prisma.user.findUniqueOrThrow({ where: { id: fac.id } });
    expect(dbFac.failedLoginAttempts).toBe(MAX_FAILED_LOGIN_ATTEMPTS);
    expect(dbFac.lockedUntil).not.toBeNull();

    const lockedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: staffNo, password: 'TempFaculty!2026' })
      .expect(429);
    expect(lockedRes.body.error.code).toBe('TOO_MANY_REQUESTS');

    // Keep unused student variable clean
    expect(student.id).toBeTruthy();
  }, 90_000);
});
