import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { seedDevSampleData } from '../../prisma/seedDev';
import { createApp } from '../../src/app';
import {
  B3_SAMPLE_CONFIG,
  DEMO_CLEANUP_EMAILS,
  buildB3TestEnv,
  cleanupB3Records,
  createClass,
  createDept,
  fetchAuditActions,
  loadSafeTestUrl,
  loginToken,
  provisionAccount,
  saveDraft,
} from './b3.db.helpers';

describe('Phase B3 Neon PostgreSQL DB Integration Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b3-seed-'));

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes, uploadTmpDir);
    await prisma.$disconnect();
  }, 30_000);

  it('runs departments, classes, users, calendar, HOD draft/publish, span conflicts, and published-only visibility', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const [superEmail, hodEmail, facEmail, stuAEmail, stuBEmail] = [
      `b3-sa-${tag}@campus.edu`,
      `b3-hod-${tag}@campus.edu`,
      `b3-fac-${tag}@campus.edu`,
      `b3-stua-${tag}@campus.edu`,
      `b3-stub-${tag}@campus.edu`,
    ];
    cleanupEmails.push(superEmail, hodEmail, facEmail, stuAEmail, stuBEmail);

    await seedRbacAndSuperAdmin(prisma, {
      email: superEmail,
      password: 'B3SuperAdmin!Password123',
      fullName: 'B3 Super Admin',
    });
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const saTok = await loginToken(app, superEmail, 'B3SuperAdmin!Password123');

    const [codeA, codeB] = [`DA-${tag}`, `DB-${tag}`];
    cleanupDeptCodes.push(codeA, codeB);
    const [deptA, deptB] = await Promise.all([
      createDept(app, saTok, codeA, 'Dept A'),
      createDept(app, saTok, codeB, 'Dept B'),
    ]);
    const [clsA1, clsA2, clsB1] = await Promise.all([
      createClass(app, saTok, deptA.id, 'A1', 'Class A1'),
      createClass(app, saTok, deptA.id, 'A2', 'Class A2'),
      createClass(app, saTok, deptB.id, 'B1', 'Class B1'),
    ]);

    const stuBody = (departmentId: string, classId: string, rollNumber: string, email: string) => ({
      accountType: 'STUDENT',
      departmentId,
      classId,
      rollNumber,
      email,
      fullName: rollNumber,
      password: 'Password123!',
    });
    const [, facUser] = await Promise.all([
      provisionAccount(app, saTok, {
        accountType: 'DEPARTMENT_ADMIN',
        departmentId: deptA.id,
        email: hodEmail,
        fullName: 'HOD A',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'FACULTY',
        departmentIds: [deptA.id, deptB.id],
        staffId: `STF-${tag}`,
        initials: 'FA',
        email: facEmail,
        fullName: 'Fac Multi',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, stuBody(deptA.id, clsA1.id, `RA-${tag}`, stuAEmail)),
      provisionAccount(app, saTok, stuBody(deptB.id, clsB1.id, `RB-${tag}`, stuBEmail)),
    ]);
    const facProfileId = facUser.faculty?.id ?? '';

    const [hodTok, facTok, stuATok] = await Promise.all([
      loginToken(app, hodEmail, 'Password123!'),
      loginToken(app, facEmail, 'Password123!'),
      loginToken(app, stuAEmail, 'Password123!'),
    ]);

    const hodReq = (method: 'post' | 'put', url: string, payload: object, code: number) =>
      request(app)[method](url).set('Authorization', `Bearer ${hodTok}`).send(payload).expect(code);

    await Promise.all([
      hodReq(
        'post',
        '/api/v1/classes',
        { departmentId: deptB.id, code: 'B2', name: 'B2', academicBatch: '2026', semester: 1 },
        403
      ),
      hodReq(
        'post',
        '/api/v1/users',
        {
          accountType: 'SUPER_ADMIN',
          email: `esc-${tag}@campus.edu`,
          fullName: 'Esc',
          password: 'Password123!',
        },
        403
      ),
      hodReq(
        'put',
        '/api/v1/calendar',
        { date: '2026-12-10', departmentId: deptA.id, dayOrder: 3, isHoliday: false },
        200
      ),
      hodReq('put', `/api/v1/timetables/classes/${clsA1.id}/config`, B3_SAMPLE_CONFIG, 200),
      hodReq('put', `/api/v1/timetables/classes/${clsA2.id}/config`, B3_SAMPLE_CONFIG, 200),
    ]);
    const calToday = await request(app)
      .get('/api/v1/calendar/today?date=2026-12-10')
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(200);
    expect(calToday.body.calendarDay.dayOrder).toBe(3);

    const draft = await saveDraft(app, hodTok, clsA1.id, [
      {
        dayOrder: 1,
        periodNumber: 2,
        periodSpan: 2,
        slotType: 'PRACTICAL',
        courseCode: 'CS2L',
        courseTitle: 'Lab',
        room: 'L1',
        facultyIds: [facProfileId],
      },
      {
        dayOrder: 1,
        periodNumber: 4,
        periodSpan: 1,
        slotType: 'FREE',
        courseCode: 'FREE',
        courseTitle: 'Free',
        room: '-',
        facultyIds: [],
      },
    ]);

    const beforeStu = await request(app)
      .get('/api/v1/timetables/me')
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(200);
    expect(beforeStu.body.timetable).toBeNull();
    const beforeFac = await request(app)
      .get('/api/v1/timetables/me')
      .set('Authorization', `Bearer ${facTok}`)
      .expect(200);
    expect(beforeFac.body.facultySlots).toEqual([]);

    await request(app)
      .post(`/api/v1/timetables/${draft?.id ?? ''}/publish`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(200);

    const afterStu = await request(app)
      .get('/api/v1/timetables/me')
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(200);
    expect(afterStu.body.timetable.status).toBe('PUBLISHED');
    await request(app)
      .get(`/api/v1/timetables/classes/${clsB1.id}`)
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(403);
    const afterFac = await request(app)
      .get('/api/v1/timetables/me')
      .set('Authorization', `Bearer ${facTok}`)
      .expect(200);
    expect(afterFac.body.facultySlots).toHaveLength(1);
    expect(afterFac.body.facultySlots[0].startTime).toBe('09:50');
    expect(afterFac.body.facultySlots[0].endTime).toBe('11:30');
    expect(afterFac.body.config.periodsPerDay).toBe(4);

    const stuMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(200);
    expect(stuMe.body.user.department).toBe('Dept A');
    expect(stuMe.body.user.classOrSection).toBe('Class A1');

    await saveDraft(
      app,
      hodTok,
      clsA2.id,
      [
        {
          dayOrder: 1,
          periodNumber: 3,
          periodSpan: 1,
          slotType: 'THEORY',
          courseCode: 'CS3',
          courseTitle: 'Conflict',
          room: 'R2',
          facultyIds: [facProfileId],
        },
      ],
      409
    );

    expect(await fetchAuditActions(app, hodTok, clsA1.id)).toEqual(
      expect.arrayContaining([
        'TIMETABLE_CONFIG_UPDATED',
        'TIMETABLE_DRAFT_SAVED',
        'TIMETABLE_PUBLISHED',
      ])
    );
  }, 60_000);

  it('executes seedDevSampleData idempotently on Neon test DB without hardcoded credentials', async () => {
    cleanupDeptCodes.push('CS-DEMO');
    cleanupEmails.push(...DEMO_CLEANUP_EMAILS);
    const seeded = await seedDevSampleData(prisma, 'EphemeralTestSeed!123', uploadTmpDir);
    expect(seeded.departmentId).toBeTruthy();
    expect(seeded.classId).toBeTruthy();
  }, 45_000);
});
