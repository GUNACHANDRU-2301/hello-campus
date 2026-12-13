import { PrismaClient } from '@prisma/client';
import request from 'supertest';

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
import { provisionB4aAttendanceScenario } from './b4a.db.helpers';

describe('Faculty Substitutions Neon PostgreSQL DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const cleanupSubIds: string[] = [];

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    if (!prisma) return;
    if (cleanupSubIds.length > 0) {
      await prisma.facultySubstitution
        .deleteMany({ where: { id: { in: cleanupSubIds } } })
        .catch(() => {});
    }
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  it('validates span clashes, persists substitutions + audits + outbox, updates timetables/me & attendance authz, and cancels cleanly', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const { cls, todayStr, hodTok, fac1Tok, fac2Tok, stu1Tok } = await provisionB4aAttendanceScenario(
      prisma,
      app,
      tag,
      cleanupEmails,
      cleanupDeptCodes
    );
    const slot1 = await prisma.timetableSlot.findFirstOrThrow({
      where: { timetable: { classId: cls.id }, periodNumber: 1 },
      select: { id: true },
    });
    const slot1Id = slot1.id;
    const deptA = await prisma.department.findFirstOrThrow({ where: { code: cleanupDeptCodes[0]! } });
    const saTok = await loginToken(app, `b4a-sa-${tag}@campus.edu`, 'B4aSuperAdmin!Password123');
    const fac2Prof = await prisma.facultyProfile.findFirstOrThrow({
      where: { user: { email: `b4a-fac2-${tag}@campus.edu` } },
    });
    const stu1Prof = await prisma.studentProfile.findFirstOrThrow({
      where: { user: { email: `b4a-stu1-${tag}@campus.edu` } },
    });

    // Faculty 3 (free, active) + Other-dept HOD B
    const fac3Email = `sub-fac3-${tag}@campus.edu`;
    cleanupEmails.push(fac3Email);
    const fac3User = await provisionAccount(app, saTok, {
      accountType: 'FACULTY',
      email: fac3Email,
      fullName: 'Dr. Free Sub',
      staffId: `SUBF-${tag}`,
      initials: 'FS',
      password: 'Password123!',
      departmentIds: [deptA.id],
    });
    const fac3Tok = await loginToken(app, fac3Email, 'Password123!');

    const deptBCode = `SB${tag.slice(-4)}`;
    cleanupDeptCodes.push(deptBCode);
    const deptB = await createDept(app, saTok, deptBCode, `Other Dept ${tag}`);
    const hodBEmail = `sub-hodb-${tag}@campus.edu`;
    cleanupEmails.push(hodBEmail);
    await provisionAccount(app, saTok, {
      accountType: 'DEPARTMENT_ADMIN',
      email: hodBEmail,
      fullName: 'Other HOD',
      password: 'Password123!',
      departmentId: deptB.id,
    });
    const hodBTok = await loginToken(app, hodBEmail, 'Password123!');

    // Put Faculty 2 in another published class overlapping DayOrder 1 Period 1-2
    const clsA2 = await createClass(app, saTok, deptA.id, `S${tag.slice(-3)}`, 'Clash Check Class');
    await request(app).put(`/api/v1/timetables/classes/${clsA2.id}/config`).set('Authorization', `Bearer ${hodTok}`).send(B3_SAMPLE_CONFIG).expect(200);
    const draft = await saveDraft(app, hodTok, clsA2.id, [
      {
        dayOrder: 1,
        periodNumber: 1,
        periodSpan: 1,
        slotType: 'PRACTICAL',
        courseTitle: 'Clash Lab',
        room: 'L2',
        facultyIds: [fac2Prof.id],
      },
    ]);
    await request(app).post(`/api/v1/timetables/${draft!.id}/publish`).set('Authorization', `Bearer ${hodTok}`).expect(200);

    // Cross-dept HOD B -> 403; Busy fac2 -> 409 clash
    await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', `Bearer ${hodBTok}`)
      .send({ timetableSlotId: slot1Id, date: todayStr, substituteFacultyId: fac3User.faculty!.id })
      .expect(403);

    await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ timetableSlotId: slot1Id, date: todayStr, substituteFacultyId: fac2Prof.id })
      .expect(409);

    // Suppress unused variable warning for fac2Tok cleanly or confirm fac2 is active
    expect(fac2Tok).toBeTruthy();

    // HOD A creates valid substitution with fac3 -> 201
    const subRes = await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ timetableSlotId: slot1Id, date: todayStr, substituteFacultyId: fac3User.faculty!.id, reason: 'Medical leave' })
      .expect(201);
    const subId = (subRes.body as { substitution: { id: string } }).substitution.id;
    cleanupSubIds.push(subId);

    const [auditCount, notifCount, outboxCount, baseLinks] = await Promise.all([
      prisma.substitutionAuditLog.count({ where: { substitutionId: subId } }),
      prisma.notification.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } }),
      prisma.pushDeliveryOutbox.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } }),
      prisma.timetableSlotFaculty.findMany({ where: { slotId: slot1Id } }),
    ]);
    expect(auditCount).toBe(1);
    expect(notifCount).toBeGreaterThanOrEqual(2);
    expect(outboxCount).toBeGreaterThanOrEqual(2);
    expect(baseLinks.some((l) => l.facultyId === fac3User.faculty!.id)).toBe(false);

    // Clean cancel before attendance -> CANCELLED + cancel audit, then reactivate before marking attendance
    const cancelRes = await request(app).delete(`/api/v1/substitutions/${subId}`).set('Authorization', `Bearer ${hodTok}`).expect(200);
    expect((cancelRes.body as { substitution: { status: string } }).substitution.status).toBe('CANCELLED');
    expect(await prisma.substitutionAuditLog.count({ where: { substitutionId: subId, action: 'SUBSTITUTION_CANCELLED' } })).toBe(1);

    await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ timetableSlotId: slot1Id, date: todayStr, substituteFacultyId: fac3User.faculty!.id, reason: 'Medical leave' })
      .expect(201);

    // timetables/me shows substitute for student; attendance blocks original fac1 and allows fac3
    const stuTt = await request(app).get(`/api/v1/timetables/me?date=${todayStr}`).set('Authorization', `Bearer ${stu1Tok}`).expect(200);
    const sSlot = (stuTt.body as { timetable: { slots: { id: string; substitute?: boolean }[] } }).timetable.slots.find((s) => s.id === slot1Id);
    expect(sSlot?.substitute).toBe(true);

    const attBody = { date: todayStr, records: [{ studentId: stu1Prof.id, status: 'present' }] };
    await request(app).post(`/api/v1/attendance/slots/${slot1Id}/submit`).set('Authorization', `Bearer ${fac1Tok}`).send(attBody).expect(403);
    await request(app).post(`/api/v1/attendance/slots/${slot1Id}/submit`).set('Authorization', `Bearer ${fac3Tok}`).send(attBody).expect(200);

    // Once attendance exists, cancellation must be rejected with 409
    await request(app).delete(`/api/v1/substitutions/${subId}`).set('Authorization', `Bearer ${hodTok}`).expect(409);
  }, 180_000);
});
