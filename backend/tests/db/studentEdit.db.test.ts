import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { createApp } from '../../src/app';
import {
  buildB3TestEnv,
  cleanupB3Records,
  createClass,
  createDept,
  loadSafeTestUrl,
  loginToken,
  provisionAccount,
} from './b3.db.helpers';

describe('Phase 2G-2 Neon PostgreSQL Student Details Editing DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];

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

  it('edits active/inactive student details, updates login identifier, preserves password/records, and enforces concurrency/409/HOD isolation', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const mk = (p: string) => `se-${p}-${tag}@campus.edu`;
    const [saEmail, hodAEmail, facEmail, s1Email, s2Email, sBEmail] = [
      mk('sa'),
      mk('hoda'),
      mk('fac'),
      mk('s1'),
      mk('s2'),
      mk('sb'),
    ];
    cleanupEmails.push(saEmail, hodAEmail, facEmail, s1Email, s2Email, sBEmail);

    await seedRbacAndSuperAdmin(prisma, {
      email: saEmail,
      password: 'StuEditSuper!Pass123',
      fullName: 'StuEdit SA',
    });
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const saTok = await loginToken(app, saEmail, 'StuEditSuper!Pass123');

    const [dCodeA, dCodeB] = [`SEA${tag}`, `SEB${tag}`];
    cleanupDeptCodes.push(dCodeA, dCodeB);
    const [deptA, deptB] = await Promise.all([
      createDept(app, saTok, dCodeA, 'StuEdit Dept A'),
      createDept(app, saTok, dCodeB, 'StuEdit Dept B'),
    ]);
    const [clsA, clsB] = await Promise.all([
      createClass(app, saTok, deptA.id, `SECA-${tag}`, 'StuEdit Class A'),
      createClass(app, saTok, deptB.id, `SECB-${tag}`, 'StuEdit Class B'),
    ]);

    await provisionAccount(app, saTok, {
      accountType: 'DEPARTMENT_ADMIN',
      departmentId: deptA.id,
      email: hodAEmail,
      fullName: 'StuEdit HOD A',
      password: 'Password123!',
    });
    const fac = await provisionAccount(app, saTok, {
      accountType: 'FACULTY',
      departmentIds: [deptA.id],
      staffId: `SEFAC-${tag}`,
      initials: 'SF',
      email: facEmail,
      fullName: 'StuEdit Faculty',
      password: 'Password123!',
    });
    const [s1, s2, sB] = await Promise.all([
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: deptA.id,
        classId: clsA.id,
        rollNumber: `SE1-${tag}`,
        dateOfBirth: '2004-05-14',
        email: s1Email,
        fullName: 'Original Name One',
      }),
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: deptA.id,
        classId: clsA.id,
        rollNumber: `SE2-${tag}`,
        dateOfBirth: '2004-06-15',
        email: s2Email,
        fullName: 'Second Student',
      }),
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: deptB.id,
        classId: clsB.id,
        rollNumber: `SEB-${tag}`,
        dateOfBirth: '2004-07-16',
        email: sBEmail,
        fullName: 'Dept B Student',
      }),
    ]);

    const [hodATok, facTok] = await Promise.all([
      loginToken(app, hodAEmail, 'Password123!'),
      loginToken(app, facEmail, 'Password123!'),
    ]);

    // Student initial login + password rotation so password preservation & active session stay realistic
    const s1InitLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: `SE1-${tag}`, password: '14052004' })
      .expect(200);
    const s1InitTok = s1InitLogin.body.accessToken as string;
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${s1InitTok}`)
      .send({ currentPassword: '14052004', newPassword: 'StudentNew!Pass123' })
      .expect(200);

    const s1ActiveLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: `SE1-${tag}`, password: 'StudentNew!Pass123' })
      .expect(200);
    const [s1Access, s1Refresh] = [
      s1ActiveLogin.body.accessToken as string,
      s1ActiveLogin.body.refreshToken as string,
    ];

    // Cross-department & unauthorized rejections
    await request(app)
      .patch(`/api/v1/users/${sB.id}`)
      .set('Authorization', `Bearer ${hodATok}`)
      .send({ fullName: 'Hacked' })
      .expect(403);
    await request(app)
      .patch(`/api/v1/users/${s1.id}`)
      .set('Authorization', `Bearer ${facTok}`)
      .send({ fullName: 'Faculty Hack' })
      .expect(403);
    await request(app)
      .patch(`/api/v1/users/${s1.id}`)
      .set('Authorization', `Bearer ${s1Access}`)
      .send({ fullName: 'Self Hack' })
      .expect(403);

    // Duplicate rollNumber vs existing student OR faculty staffId returns 409
    await request(app)
      .patch(`/api/v1/users/${s1.id}`)
      .set('Authorization', `Bearer ${hodATok}`)
      .send({ rollNumber: `SE2-${tag}` })
      .expect(409);
    await request(app)
      .patch(`/api/v1/users/${s1.id}`)
      .set('Authorization', `Bearer ${hodATok}`)
      .send({ rollNumber: `SEFAC-${tag}` })
      .expect(409);
    await request(app)
      .patch(`/api/v1/users/${fac.id}`)
      .set('Authorization', `Bearer ${hodATok}`)
      .send({ fullName: 'Not A Student' })
      .expect(400);

    // Successful edit preserves immutable IDs, updates login identifier, preserves password/session, and logs audit
    const s1Before = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: s1.id } });
    const editRes = await request(app)
      .patch(`/api/v1/users/${s1.id}`)
      .set('Authorization', `Bearer ${hodATok}`)
      .send({ fullName: 'Updated Student One', rollNumber: ` se1n-${tag} ` })
      .expect(200);
    expect(editRes.body.user.id).toBe(s1.id);
    expect(editRes.body.user.fullName).toBe('Updated Student One');
    expect(editRes.body.user.student.id).toBe(s1Before.id);
    expect(editRes.body.user.student.rollNumber).toBe(`SE1N-${tag}`);
    expect(editRes.body.user.student.classId).toBe(clsA.id);

    // Active session & /auth/me immediately reflect updated details without forced logout
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${s1Access}`)
      .expect(200);
    expect(meRes.body.user.fullName).toBe('Updated Student One');
    expect(meRes.body.user.rollOrStaffId).toBe(`SE1N-${tag}`);
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: s1Refresh }).expect(200);

    // Old register number fails; new register number authenticates with preserved password
    await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: `SE1-${tag}`, password: 'StudentNew!Pass123' })
      .expect(401);
    const reLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: `se1n-${tag}`, password: 'StudentNew!Pass123' })
      .expect(200);
    expect(reLogin.body.user.id).toBe(s1.id);

    // Works cleanly for inactive students too
    await request(app)
      .post(`/api/v1/users/${s2.id}/deactivate`)
      .set('Authorization', `Bearer ${hodATok}`)
      .expect(200);
    const editInactive = await request(app)
      .patch(`/api/v1/users/${s2.id}`)
      .set('Authorization', `Bearer ${saTok}`)
      .send({ fullName: 'Inactive Edited', rollNumber: `SE2N-${tag}` })
      .expect(200);
    expect(editInactive.body.user.isActive).toBe(false);
    expect(editInactive.body.user.student.rollNumber).toBe(`SE2N-${tag}`);

    // Audit log preserves previous/updated values without passwords or tokens
    const audit = await prisma.authAuditLog.findFirst({
      where: { action: 'STUDENT_DETAILS_UPDATED', targetId: s1.id },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit?.metadata)).toContain('Original Name One');
    expect(JSON.stringify(audit?.metadata)).toContain(`SE1N-${tag}`);
    expect(JSON.stringify(audit?.metadata)).not.toContain('StudentNew!Pass123');

    // Concurrent updates competing for same target rollNumber: exactly one wins, one gets 409
    const raceRoll = `SERACE-${tag}`;
    const [race1, race2] = await Promise.all([
      request(app)
        .patch(`/api/v1/users/${s1.id}`)
        .set('Authorization', `Bearer ${saTok}`)
        .send({ rollNumber: raceRoll }),
      request(app)
        .patch(`/api/v1/users/${s2.id}`)
        .set('Authorization', `Bearer ${saTok}`)
        .send({ rollNumber: raceRoll }),
    ]);
    expect([race1.status, race2.status].sort()).toEqual([200, 409]);
  }, 60_000);
});
