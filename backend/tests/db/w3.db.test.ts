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

describe('Step W3 Neon PostgreSQL CSV Bulk Import & User Actions DB Tests', () => {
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

  it('runs CSV import (preview, commit, cross-dept & duplicate blocks) and user lifecycle actions with audit logs', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const mk = (p: string) => `w3-${p}-${tag}@campus.edu`;
    const [saEmail, caEmail, hodEmail, s1Email, s2Email, sBEmail, f1Email, f2Email] = [
      mk('sa'),
      mk('ca'),
      mk('hod'),
      mk('s1'),
      mk('s2'),
      mk('sb'),
      mk('f1'),
      mk('f2'),
    ];
    cleanupEmails.push(saEmail, caEmail, hodEmail, s1Email, s2Email, sBEmail, f1Email, f2Email);

    await seedRbacAndSuperAdmin(prisma, {
      email: saEmail,
      password: 'W3SuperAdmin!Pass123',
      fullName: 'W3 SA',
    });
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const saTok = await loginToken(app, saEmail, 'W3SuperAdmin!Pass123');

    const [dCodeA, dCodeB] = [`W3A${tag}`, `W3B${tag}`];
    cleanupDeptCodes.push(dCodeA, dCodeB);
    const [deptA, deptB] = await Promise.all([
      createDept(app, saTok, dCodeA, 'W3 Dept A'),
      createDept(app, saTok, dCodeB, 'W3 Dept B'),
    ]);
    const [_clsA, clsB] = await Promise.all([
      createClass(app, saTok, deptA.id, 'W3CA', 'Class W3 A'),
      createClass(app, saTok, deptB.id, 'W3CB', 'Class W3 B'),
    ]);

    const caUser = await provisionAccount(app, saTok, {
      accountType: 'COLLEGE_ADMIN',
      email: caEmail,
      fullName: 'W3 CA',
      password: 'Password123!',
    });
    await provisionAccount(app, saTok, {
      accountType: 'DEPARTMENT_ADMIN',
      departmentId: deptA.id,
      email: hodEmail,
      fullName: 'W3 HOD',
      password: 'Password123!',
    });
    await provisionAccount(app, saTok, {
      accountType: 'STUDENT',
      departmentId: deptB.id,
      classId: clsB.id,
      rollNumber: `W3B-${tag}`,
      dateOfBirth: '2004-03-10',
      email: sBEmail,
      fullName: 'Student B',
    });
    const [hodTok, caTok] = await Promise.all([
      loginToken(app, hodEmail, 'Password123!'),
      loginToken(app, caEmail, 'Password123!'),
    ]);

    const postCsv = (
      path: string,
      accountType: string,
      csv: string,
      expected: number,
      tok = hodTok
    ) =>
      request(app)
        .post(path)
        .set('Authorization', `Bearer ${tok}`)
        .field('accountType', accountType)
        .attach('file', Buffer.from(csv), 'upload.csv')
        .expect(expected);

    await postCsv(
      '/api/v1/users/import/preview',
      'STUDENT',
      `email,fullName,rollNumber,dateOfBirth,departmentCode,classCode\n${s1Email},Cross,W3X${tag},14052004,${dCodeB},W3CB\n`,
      403
    );

    const prevRes = await postCsv(
      '/api/v1/users/import/preview',
      'STUDENT',
      [
        'email,fullName,rollNumber,dateOfBirth,departmentCode,classCode',
        `${s1Email},Valid One,W3S1-${tag},14052004,${dCodeA},W3CA`,
        `${s2Email},Bad Class,W3S2-${tag},2004-06-15,${dCodeA},NOPE`,
      ].join('\n'),
      200
    );
    expect(prevRes.body.preview).toMatchObject({ validCount: 1, errorCount: 1 });

    const commitStu = await postCsv(
      '/api/v1/users/import/commit',
      'STUDENT',
      [
        'email,fullName,rollNumber,dateOfBirth,departmentCode,classCode',
        `${s1Email},Student One,W3S1-${tag},14052004,${dCodeA},W3CA`,
        `${s2Email},Student Two,W3S2-${tag},2004-06-15,${dCodeA},W3CA`,
      ].join('\n'),
      201
    );
    expect(commitStu.body.result.importedCount).toBe(2);

    const commitFac = await postCsv(
      '/api/v1/users/import/commit',
      'FACULTY',
      [
        'email,fullName,staffId,initials,designation,departmentCodes,temporaryPassword',
        `${f1Email},Fac One,W3F1-${tag},FO,Prof,${dCodeA},`,
        `${f2Email},Fac Two,W3F2-${tag},FT,Prof,${dCodeA},SuppliedFac!123`,
      ].join('\n'),
      201
    );
    expect(commitFac.body.result.generatedPasswords).toHaveLength(1);
    const genTempPw = commitFac.body.result.generatedPasswords[0].temporaryPassword as string;

    await postCsv(
      '/api/v1/users/import/commit',
      'STUDENT',
      `email,fullName,rollNumber,dateOfBirth,departmentCode,classCode\ndup-${tag}@campus.edu,Dup StaffId,W3F1-${tag},14052004,${dCodeA},W3CA\n`,
      409
    );

    const login = (identifier: string, password: string, code = 200) =>
      request(app).post('/api/v1/auth/login').send({ identifier, password }).expect(code);
    const act = (url: string, bearer: string, code: number, body?: object) => {
      const r = request(app).post(url).set('Authorization', `Bearer ${bearer}`);
      return (body ? r.send(body) : r).expect(code);
    };

    const f1Login = await login(`W3F1-${tag}`, genTempPw, 200);
    expect(f1Login.body.user.mustRotatePassword).toBe(true);

    const s1Login = await login(`W3S1-${tag}`, '14052004', 200);
    expect(s1Login.body.user.mustRotatePassword).toBe(true);
    const [s1Id, s1Refresh] = [s1Login.body.user.id as string, s1Login.body.refreshToken as string];

    for (let i = 0; i < 5; i += 1) await login(`W3S1-${tag}`, 'WrongPassword1!', 401);
    await login(`W3S1-${tag}`, '14052004', 429);
    await act(`/api/v1/users/${s1Id}/unlock`, hodTok, 200);
    await login(`W3S1-${tag}`, '14052004', 200);

    const resetRes = await act(`/api/v1/users/${s1Id}/reset-password`, hodTok, 200, {});
    const resetTempPw = resetRes.body.temporaryPassword as string;
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: s1Refresh }).expect(401);
    const s1AfterReset = await login(s1Email, resetTempPw, 200);
    expect(s1AfterReset.body.user.mustRotatePassword).toBe(true);

    const hodRow = await prisma.user.findUnique({
      where: { email: hodEmail },
      select: { id: true },
    });
    await act(`/api/v1/users/${caUser.id}/reset-password`, hodTok, 403, {});
    await act(`/api/v1/users/${hodRow!.id}/deactivate`, caTok, 403);
    await act(`/api/v1/users/${caUser.id}/deactivate`, caTok, 403);
    await act(`/api/v1/users/${caUser.id}/reset-password`, saTok, 200, {});

    const sBUser = await prisma.user.findUnique({
      where: { email: sBEmail },
      select: { id: true },
    });
    await act(`/api/v1/users/${sBUser!.id}/deactivate`, hodTok, 403);
    await act(`/api/v1/users/${s1Id}/deactivate`, hodTok, 200);
    await login(s1Email, resetTempPw, 403);
    await act(`/api/v1/users/${s1Id}/reactivate`, hodTok, 200);
    await login(s1Email, resetTempPw, 200);
    const audits = await prisma.authAuditLog.findMany({
      where: {
        OR: [{ targetId: s1Id }, { actorUserId: hodRow!.id, action: 'USER_BULK_IMPORTED' }],
      },
      select: { action: true, metadata: true },
    });
    expect(audits.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'USER_BULK_IMPORTED',
        'USER_UNLOCKED',
        'USER_PASSWORD_RESET',
        'USER_DEACTIVATED',
        'USER_REACTIVATED',
      ])
    );
    expect(JSON.stringify(audits)).not.toContain(resetTempPw);
    expect(JSON.stringify(audits)).not.toContain(genTempPw);
  }, 120_000);
});
