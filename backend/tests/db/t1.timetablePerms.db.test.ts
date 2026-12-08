import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { createApp } from '../../src/app';
import {
  B3_SAMPLE_CONFIG,
  buildB3TestEnv,
  cleanupB3Records,
  createClass,
  createDept,
  loadSafeTestUrl,
  loginToken,
  provisionAccount,
  saveDraft,
} from './b3.db.helpers';

describe('Step T1 Neon PostgreSQL HOD-Only Timetable Write DB Tests', () => {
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

  it('blocks SUPER_ADMIN and COLLEGE_ADMIN writes (403), allows HOD own-dept writes with HOD audit actor, and allows admin reads (200)', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const mk = (p: string) => `t1-${p}-${tag}@campus.edu`;
    const [saEmail, caEmail, hodEmail, facEmail, stuEmail] = [
      mk('sa'),
      mk('ca'),
      mk('hod'),
      mk('fac'),
      mk('stu'),
    ];
    cleanupEmails.push(saEmail, caEmail, hodEmail, facEmail, stuEmail);

    await seedRbacAndSuperAdmin(prisma, {
      email: saEmail,
      password: 'T1SuperAdmin!Pass123',
      fullName: 'T1 Super Admin',
    });
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const saTok = await loginToken(app, saEmail, 'T1SuperAdmin!Pass123');

    const [dCodeA, dCodeB] = [`T1A${tag}`, `T1B${tag}`];
    cleanupDeptCodes.push(dCodeA, dCodeB);
    const [deptA, deptB] = await Promise.all([
      createDept(app, saTok, dCodeA, 'T1 Dept A'),
      createDept(app, saTok, dCodeB, 'T1 Dept B'),
    ]);
    const [clsA, clsB] = await Promise.all([
      createClass(app, saTok, deptA.id, 'T1CA', 'T1 Class A'),
      createClass(app, saTok, deptB.id, 'T1CB', 'T1 Class B'),
    ]);

    const [, , facUser] = await Promise.all([
      provisionAccount(app, saTok, {
        accountType: 'COLLEGE_ADMIN',
        email: caEmail,
        fullName: 'T1 CA',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'DEPARTMENT_ADMIN',
        departmentId: deptA.id,
        email: hodEmail,
        fullName: 'T1 HOD A',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'FACULTY',
        departmentIds: [deptA.id],
        staffId: `T1F-${tag}`,
        initials: 'TF',
        email: facEmail,
        fullName: 'T1 Fac',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: deptA.id,
        classId: clsA.id,
        rollNumber: `T1S-${tag}`,
        dateOfBirth: '2004-05-14',
        email: stuEmail,
        fullName: 'T1 Stu',
      }),
    ]);

    const [caTok, hodTok, facTok, stuTok] = await Promise.all([
      loginToken(app, caEmail, 'Password123!'),
      loginToken(app, hodEmail, 'Password123!'),
      loginToken(app, facEmail, 'Password123!'),
      loginToken(app, stuEmail, '14052004'),
    ]);

    // HOD own-dept writes succeed; HOD other-dept rejected (403)
    await request(app)
      .put(`/api/v1/timetables/classes/${clsA.id}/config`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(B3_SAMPLE_CONFIG)
      .expect(200);
    await request(app)
      .put(`/api/v1/timetables/classes/${clsB.id}/config`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(B3_SAMPLE_CONFIG)
      .expect(403);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsB.id}/draft`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(403);

    const draft = await saveDraft(app, hodTok, clsA.id, [
      {
        dayOrder: 1,
        periodNumber: 1,
        periodSpan: 1,
        slotType: 'THEORY',
        courseCode: 'CS1',
        courseTitle: 'Intro',
        room: 'R1',
        facultyIds: [facUser.faculty!.id],
      },
    ]);

    // SUPER_ADMIN & COLLEGE_ADMIN blocked from all writes (403), allowed on all read endpoints (200)
    for (const adminTok of [caTok, saTok]) {
      await request(app)
        .put(`/api/v1/timetables/classes/${clsA.id}/config`)
        .set('Authorization', `Bearer ${adminTok}`)
        .send(B3_SAMPLE_CONFIG)
        .expect(403);
      await request(app)
        .put(`/api/v1/timetables/classes/${clsA.id}/draft`)
        .set('Authorization', `Bearer ${adminTok}`)
        .send({
          academicTerm: '2026-EVEN',
          slots: [
            {
              dayOrder: 1,
              periodNumber: 1,
              periodSpan: 1,
              slotType: 'FREE',
              courseCode: 'FREE',
              courseTitle: 'Free',
              room: '-',
              facultyIds: [],
            },
          ],
        })
        .expect(403);
      await request(app)
        .post(`/api/v1/timetables/${draft!.id}/publish`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(403);

      await request(app)
        .get(`/api/v1/timetables/classes/${clsA.id}/config`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      await request(app)
        .get(`/api/v1/timetables/classes/${clsA.id}/draft`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      await request(app)
        .get(`/api/v1/timetables/classes/${clsA.id}/versions`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      await request(app)
        .get(`/api/v1/timetables/classes/${clsA.id}/audit`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
    }

    await request(app)
      .post(`/api/v1/timetables/${draft!.id}/publish`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(200);

    // Audit actor equals the HOD
    const auditRes = await request(app)
      .get(`/api/v1/timetables/classes/${clsA.id}/audit`)
      .set('Authorization', `Bearer ${caTok}`)
      .expect(200);
    expect(auditRes.body.audits[0]?.actorName).toBe('T1 HOD A');

    // Student & faculty continue seeing published timetable only
    const [stuMe, facMe] = await Promise.all([
      request(app)
        .get('/api/v1/timetables/me')
        .set('Authorization', `Bearer ${stuTok}`)
        .expect(200),
      request(app)
        .get('/api/v1/timetables/me')
        .set('Authorization', `Bearer ${facTok}`)
        .expect(200),
    ]);
    expect(stuMe.body.timetable.status).toBe('PUBLISHED');
    expect(facMe.body.facultySlots).toHaveLength(1);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsA.id}/draft`)
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(403);
  }, 60_000);
});
