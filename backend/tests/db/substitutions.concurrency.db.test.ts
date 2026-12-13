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

describe('Substitutions & Attendance Concurrency + Data Integrity DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const cleanupClassIds: string[] = [];

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    if (!prisma) return;
    if (cleanupClassIds.length > 0) {
      await prisma.facultySubstitution
        .deleteMany({ where: { timetableSlot: { timetable: { classId: { in: cleanupClassIds } } } } })
        .catch(() => {});
    }
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  async function publishSlotForClass(
    app: ReturnType<typeof createApp>,
    hodTok: string,
    classId: string,
    periodNumber: number,
    facultyId: string,
    courseTitle: string
  ): Promise<string> {
    await request(app)
      .put(`/api/v1/timetables/classes/${classId}/config`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(B3_SAMPLE_CONFIG)
      .expect(200);
    const draft = await saveDraft(app, hodTok, classId, [
      { dayOrder: 1, periodNumber, periodSpan: 1, slotType: 'THEORY', courseTitle, room: 'R10', facultyIds: [facultyId] },
    ]);
    await request(app).post(`/api/v1/timetables/${draft!.id}/publish`).set('Authorization', `Bearer ${hodTok}`).expect(200);
    const slot = await prisma.timetableSlot.findFirstOrThrow({ where: { timetableId: draft!.id, periodNumber } });
    return slot.id;
  }

  it('enforces post-mark 409 rejections, no duplicates/overwrites, valid reactivation, ownership & notification integrity', async () => {
    const tag = `i${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const { cls, todayStr, hodTok, fac1Tok, fac2Tok } = await provisionB4aAttendanceScenario(
      prisma,
      app,
      tag,
      cleanupEmails,
      cleanupDeptCodes
    );
    cleanupClassIds.push(cls.id);
    const deptA = await prisma.department.findFirstOrThrow({ where: { code: `B4D-${tag}` } });
    const saTok = await loginToken(app, `b4a-sa-${tag}@campus.edu`, 'B4aSuperAdmin!Password123');
    const [slot1, slot2, fac1Prof, fac2Prof, stu1Prof] = await Promise.all([
      prisma.timetableSlot.findFirstOrThrow({ where: { timetable: { classId: cls.id }, periodNumber: 1 } }),
      prisma.timetableSlot.findFirstOrThrow({ where: { timetable: { classId: cls.id }, periodNumber: 2 } }),
      prisma.facultyProfile.findFirstOrThrow({ where: { user: { email: `b4a-fac1-${tag}@campus.edu` } } }),
      prisma.facultyProfile.findFirstOrThrow({ where: { user: { email: `b4a-fac2-${tag}@campus.edu` } } }),
      prisma.studentProfile.findFirstOrThrow({ where: { user: { email: `b4a-stu1-${tag}@campus.edu` } } }),
    ]);

    const fac3Email = `sub3-${tag}@campus.edu`;
    const fac4Email = `sub4-${tag}@campus.edu`;
    const hodBEmail = `hodb-${tag}@campus.edu`;
    cleanupEmails.push(fac3Email, fac4Email, hodBEmail);
    const deptBCode = `CB${tag.slice(-4)}`;
    cleanupDeptCodes.push(deptBCode);

    const [fac3, fac4, deptB] = await Promise.all([
      provisionAccount(app, saTok, { accountType: 'FACULTY', email: fac3Email, fullName: 'Sub Three', staffId: `F3-${tag}`, initials: 'S3', password: 'Password123!', departmentIds: [deptA.id] }),
      provisionAccount(app, saTok, { accountType: 'FACULTY', email: fac4Email, fullName: 'Sub Four', staffId: `F4-${tag}`, initials: 'S4', password: 'Password123!', departmentIds: [deptA.id] }),
      createDept(app, saTok, deptBCode, `Other Dept ${tag}`),
    ]);
    await provisionAccount(app, saTok, { accountType: 'DEPARTMENT_ADMIN', email: hodBEmail, fullName: 'HOD B', password: 'Password123!', departmentId: deptB.id });
    const [fac4Tok, hodBTok] = await Promise.all([loginToken(app, fac4Email, 'Password123!'), loginToken(app, hodBEmail, 'Password123!')]);

    // 1. Original marks slot1 -> post-mark substitution & cross-dept HOD are rejected without notifications
    await request(app).post(`/api/v1/attendance/slots/${slot1.id}/submit`).set('Authorization', `Bearer ${fac1Tok}`).send({ date: todayStr, records: [{ studentId: stu1Prof.id, status: 'present' }] }).expect(200);
    const notifBeforeReject = await prisma.notification.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } });
    const outboxBeforeReject = await prisma.pushDeliveryOutbox.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } });

    await request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slot1.id, date: todayStr, substituteFacultyId: fac3.faculty!.id }).expect(409);
    await request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodBTok}`).send({ timetableSlotId: slot2.id, date: todayStr, substituteFacultyId: fac3.faculty!.id }).expect(403);
    expect(await prisma.facultySubstitution.count({ where: { timetableSlotId: slot1.id } })).toBe(0);
    expect(await prisma.notification.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } })).toBe(notifBeforeReject);
    expect(await prisma.pushDeliveryOutbox.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } })).toBe(outboxBeforeReject);

    // 2. Valid substitution on slot2 -> duplicate 409 -> cancel 200 -> reactivate with fac4 201
    const subCreate = await request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slot2.id, date: todayStr, substituteFacultyId: fac3.faculty!.id }).expect(201);
    const subId = (subCreate.body as { substitution: { id: string } }).substitution.id;
    const notifAfterCreate = await prisma.notification.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } });

    await request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slot2.id, date: todayStr, substituteFacultyId: fac4.faculty!.id }).expect(409);
    expect((await prisma.facultySubstitution.findUniqueOrThrow({ where: { id: subId } })).substituteFacultyId).toBe(fac3.faculty!.id);
    expect(await prisma.notification.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } })).toBe(notifAfterCreate);

    await request(app).delete(`/api/v1/substitutions/${subId}`).set('Authorization', `Bearer ${hodTok}`).expect(200);
    const reactivated = await request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slot2.id, date: todayStr, substituteFacultyId: fac4.faculty!.id, reason: 'Reassigned' }).expect(201);
    expect((reactivated.body as { substitution: { id: string; substituteFacultyId: string; status: string } }).substitution).toMatchObject({ id: subId, substituteFacultyId: fac4.faculty!.id, status: 'ACTIVE' });

    // 3. Original fac2 blocked (403); substitute fac4 marks (200); cancel blocked (409); HOD correction preserves facultyId
    await request(app).post(`/api/v1/attendance/slots/${slot2.id}/submit`).set('Authorization', `Bearer ${fac2Tok}`).send({ date: todayStr, records: [{ studentId: stu1Prof.id, status: 'present' }] }).expect(403);
    await request(app).post(`/api/v1/attendance/slots/${slot2.id}/submit`).set('Authorization', `Bearer ${fac4Tok}`).send({ date: todayStr, records: [{ studentId: stu1Prof.id, status: 'present' }] }).expect(200);

    const notifBeforeCancelReject = await prisma.notification.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } });
    await request(app).delete(`/api/v1/substitutions/${subId}`).set('Authorization', `Bearer ${hodTok}`).expect(409);
    expect((await prisma.facultySubstitution.findUniqueOrThrow({ where: { id: subId } })).status).toBe('ACTIVE');
    expect(await prisma.notification.count({ where: { targetId: cls.id, targetKind: 'TIMETABLE' } })).toBe(notifBeforeCancelReject);

    await request(app).post(`/api/v1/attendance/slots/${slot2.id}/submit`).set('Authorization', `Bearer ${hodTok}`).send({ date: todayStr, reason: 'Late entry fix', records: [{ studentId: stu1Prof.id, status: 'late' }] }).expect(200);
    const [slot1Session, slot2Session] = await Promise.all([
      prisma.attendanceSession.findUniqueOrThrow({ where: { timetableSlotId_sessionDate: { timetableSlotId: slot1.id, sessionDate: new Date(`${todayStr}T00:00:00.000Z`) } } }),
      prisma.attendanceSession.findUniqueOrThrow({ where: { timetableSlotId_sessionDate: { timetableSlotId: slot2.id, sessionDate: new Date(`${todayStr}T00:00:00.000Z`) } }, include: { records: true } }),
    ]);
    expect(slot1Session.facultyId).toBe(fac1Prof.id);
    expect(slot2Session.facultyId).toBe(fac4.faculty!.id);
    expect(fac2Prof.id).not.toBe(slot2Session.facultyId);
    expect(slot2Session.records[0]?.status).toBe('LATE');
  }, 180_000);

  it('serializes concurrent same-slot, overlapping-substitute, and attendance/substitution races cleanly', async () => {
    const tag = `c${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const { cls, todayStr, hodTok, fac1Tok } = await provisionB4aAttendanceScenario(
      prisma,
      app,
      tag,
      cleanupEmails,
      cleanupDeptCodes
    );
    cleanupClassIds.push(cls.id);
    const deptA = await prisma.department.findFirstOrThrow({ where: { code: `B4D-${tag}` } });
    const saTok = await loginToken(app, `b4a-sa-${tag}@campus.edu`, 'B4aSuperAdmin!Password123');
    const [fac1Prof, fac2Prof, stu1Prof] = await Promise.all([
      prisma.facultyProfile.findFirstOrThrow({ where: { user: { email: `b4a-fac1-${tag}@campus.edu` } } }),
      prisma.facultyProfile.findFirstOrThrow({ where: { user: { email: `b4a-fac2-${tag}@campus.edu` } } }),
      prisma.studentProfile.findFirstOrThrow({ where: { user: { email: `b4a-stu1-${tag}@campus.edu` } } }),
    ]);

    const [subAEmail, subBEmail, subCEmail, origB2Email] = [
      `ca-${tag}@campus.edu`,
      `cb-${tag}@campus.edu`,
      `cc-${tag}@campus.edu`,
      `ob2-${tag}@campus.edu`,
    ];
    cleanupEmails.push(subAEmail, subBEmail, subCEmail, origB2Email);
    const [subA, subB, subC, origB2, clsB1, clsB2, clsC] = await Promise.all([
      provisionAccount(app, saTok, { accountType: 'FACULTY', email: subAEmail, fullName: 'Conc Sub A', staffId: `CA-${tag}`, initials: 'CA', password: 'Password123!', departmentIds: [deptA.id] }),
      provisionAccount(app, saTok, { accountType: 'FACULTY', email: subBEmail, fullName: 'Conc Sub B', staffId: `CB-${tag}`, initials: 'CB', password: 'Password123!', departmentIds: [deptA.id] }),
      provisionAccount(app, saTok, { accountType: 'FACULTY', email: subCEmail, fullName: 'Conc Sub C', staffId: `CC-${tag}`, initials: 'CC', password: 'Password123!', departmentIds: [deptA.id] }),
      provisionAccount(app, saTok, { accountType: 'FACULTY', email: origB2Email, fullName: 'Orig B2', staffId: `OB-${tag}`, initials: 'OB', password: 'Password123!', departmentIds: [deptA.id] }),
      createClass(app, saTok, deptA.id, `B1${tag.slice(-3)}`, 'Race Class B1'),
      createClass(app, saTok, deptA.id, `B2${tag.slice(-3)}`, 'Race Class B2'),
      createClass(app, saTok, deptA.id, `CC${tag.slice(-3)}`, 'Race Class C'),
    ]);
    cleanupClassIds.push(clsB1.id, clsB2.id, clsC.id);
    const [subATok, subBTok] = await Promise.all([
      loginToken(app, subAEmail, 'Password123!'),
      loginToken(app, subBEmail, 'Password123!'),
    ]);

    const slot1 = await prisma.timetableSlot.findFirstOrThrow({ where: { timetable: { classId: cls.id }, periodNumber: 1 } });
    const [slotB1Id, slotB2Id, slotCId] = await Promise.all([
      publishSlotForClass(app, hodTok, clsB1.id, 1, fac2Prof.id, 'Parallel 1'),
      publishSlotForClass(app, hodTok, clsB2.id, 1, origB2.faculty!.id, 'Parallel 2'),
      publishSlotForClass(app, hodTok, clsC.id, 2, fac1Prof.id, 'Race C'),
    ]);

    // Case 1: Concurrent requests for the same slot & date -> strictly one 201 and one 409
    const sameSlotRaces = await Promise.all([
      request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slotB1Id, date: todayStr, substituteFacultyId: subA.faculty!.id }),
      request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slotB1Id, date: todayStr, substituteFacultyId: subB.faculty!.id }),
    ]);
    expect(sameSlotRaces.map((r) => r.status).sort()).toEqual([201, 409]);

    // Case 2: Concurrent overlapping assignments for the same unused substitute (subC on two Period 1 slots) -> strictly one 201 and one 409
    const sameSubRaces = await Promise.all([
      request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slotB2Id, date: todayStr, substituteFacultyId: subC.faculty!.id }),
      request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slot1.id, date: todayStr, substituteFacultyId: subC.faculty!.id }),
    ]);
    expect(sameSubRaces.map((r) => r.status).sort()).toEqual([201, 409]);

    // Case 3: Concurrent original attendance submit + substitution creation on slotC
    await prisma.studentProfile.update({ where: { id: stu1Prof.id }, data: { classId: clsC.id } });
    const [attVsCreateAtt, attVsCreateSub] = await Promise.all([
      request(app).post(`/api/v1/attendance/slots/${slotCId}/submit`).set('Authorization', `Bearer ${fac1Tok}`).send({ date: todayStr, records: [{ studentId: stu1Prof.id, status: 'present' }] }),
      request(app).post('/api/v1/substitutions').set('Authorization', `Bearer ${hodTok}`).send({ timetableSlotId: slotCId, date: todayStr, substituteFacultyId: subC.faculty!.id }),
    ]);
    if (attVsCreateAtt.status === 200) {
      expect(attVsCreateSub.status).toBe(409);
      expect(await prisma.facultySubstitution.count({ where: { timetableSlotId: slotCId } })).toBe(0);
    } else {
      expect([attVsCreateAtt.status, attVsCreateSub.status]).toEqual([403, 201]);
      expect(await prisma.attendanceSession.count({ where: { timetableSlotId: slotCId } })).toBe(0);
    }

    // Case 4: Concurrent substitute attendance submit + substitution cancellation on slotB1 (owned by Case 1 winner)
    await prisma.studentProfile.update({ where: { id: stu1Prof.id }, data: { classId: clsB1.id } });
    const activeB1 = await prisma.facultySubstitution.findFirstOrThrow({ where: { timetableSlotId: slotB1Id, status: 'ACTIVE' } });
    const winnerSubTok = activeB1.substituteFacultyId === subA.faculty!.id ? subATok : subBTok;
    const [attVsCancelAtt, attVsCancelDel] = await Promise.all([
      request(app).post(`/api/v1/attendance/slots/${slotB1Id}/submit`).set('Authorization', `Bearer ${winnerSubTok}`).send({ date: todayStr, records: [{ studentId: stu1Prof.id, status: 'present' }] }),
      request(app).delete(`/api/v1/substitutions/${activeB1.id}`).set('Authorization', `Bearer ${hodTok}`),
    ]);
    if (attVsCancelAtt.status === 200) {
      expect(attVsCancelDel.status).toBe(409);
      expect((await prisma.facultySubstitution.findUniqueOrThrow({ where: { id: activeB1.id } })).status).toBe('ACTIVE');
    } else {
      expect([attVsCancelAtt.status, attVsCancelDel.status]).toEqual([403, 200]);
      expect(await prisma.attendanceSession.count({ where: { timetableSlotId: slotB1Id } })).toBe(0);
    }
  }, 180_000);
});
