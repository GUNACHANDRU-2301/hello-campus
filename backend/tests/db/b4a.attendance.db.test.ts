import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { createApp } from '../../src/app';
import { buildB3TestEnv, cleanupB3Records, loadSafeTestUrl } from './b3.db.helpers';
import { provisionB4aAttendanceScenario } from './b4a.db.helpers';

describe('Phase B4a Neon PostgreSQL Attendance DB Integration Tests', () => {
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

  it('enforces slot ownership, atomic bulk submit, 24h edit window, HOD override + audit, and student-only summary', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const { cls, todayStr, hodTok, fac1Tok, fac2Tok, stu1Tok, stu2Tok } =
      await provisionB4aAttendanceScenario(prisma, app, tag, cleanupEmails, cleanupDeptCodes);

    const fac1Today = await request(app)
      .get(`/api/v1/attendance/today-sessions?date=${todayStr}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(200);
    expect(fac1Today.body.sessions).toHaveLength(1);
    const fac1SlotId = fac1Today.body.sessions[0].slotId as string;

    const fac2Today = await request(app)
      .get(`/api/v1/attendance/today-sessions?date=${todayStr}`)
      .set('Authorization', `Bearer ${fac2Tok}`)
      .expect(200);
    const fac2SlotId = fac2Today.body.sessions[0].slotId as string;

    await request(app)
      .get(`/api/v1/attendance/slots/${fac2SlotId}/roster?date=${todayStr}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(403);

    const rosterRes = await request(app)
      .get(`/api/v1/attendance/slots/${fac1SlotId}/roster?date=${todayStr}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(200);
    const rows = rosterRes.body.rows as Array<{ studentId: string; rollNumber: string }>;
    expect(rows).toHaveLength(2);
    const s1 = rows.find((r) => r.rollNumber === `S1-${tag}`)!;
    const s2 = rows.find((r) => r.rollNumber === `S2-${tag}`)!;

    const firstSubmit = await request(app)
      .post(`/api/v1/attendance/slots/${fac1SlotId}/submit`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        date: todayStr,
        records: [
          { studentId: s1.studentId, status: 'present' },
          { studentId: s2.studentId, status: 'absent' },
        ],
      })
      .expect(200);
    expect(firstSubmit.body.action).toBe('ATTENDANCE_MARKED');

    const secondSubmit = await request(app)
      .post(`/api/v1/attendance/slots/${fac1SlotId}/submit`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        date: todayStr,
        records: [
          { studentId: s1.studentId, status: 'onDuty' },
          { studentId: s2.studentId, status: 'absent' },
        ],
      })
      .expect(200);
    expect(secondSubmit.body.sessionId).toBe(firstSubmit.body.sessionId);
    expect(secondSubmit.body.action).toBe('ATTENDANCE_UPDATED');

    const stu1Sum = await request(app)
      .get('/api/v1/attendance/me/summary')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    expect(stu1Sum.body.overallPercentage).toBe(100);
    expect(stu1Sum.body.thresholdPercent).toBe(75);

    const stu2Sum = await request(app)
      .get('/api/v1/attendance/me/summary')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .expect(200);
    expect(stu2Sum.body.overallPercentage).toBe(0);

    await prisma.attendanceSession.update({
      where: { id: firstSubmit.body.sessionId as string },
      data: { editableUntil: new Date(Date.now() - 60_000) },
    });

    await request(app)
      .post(`/api/v1/attendance/slots/${fac1SlotId}/submit`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        date: todayStr,
        records: [
          { studentId: s1.studentId, status: 'present' },
          { studentId: s2.studentId, status: 'present' },
        ],
      })
      .expect(403);

    const hodCorrection = await request(app)
      .post(`/api/v1/attendance/slots/${fac1SlotId}/submit`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({
        date: todayStr,
        reason: 'Approved medical slip',
        records: [
          { studentId: s1.studentId, status: 'present' },
          { studentId: s2.studentId, status: 'onDuty' },
        ],
      })
      .expect(200);
    expect(hodCorrection.body.action).toBe('ATTENDANCE_HOD_CORRECTION');

    const auditRes = await request(app)
      .get(`/api/v1/attendance/classes/${cls.id}/audit`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(200);
    const actions = (auditRes.body.audits as Array<{ action: string }>).map((a) => a.action);
    expect(actions).toContain('ATTENDANCE_HOD_CORRECTION');
    expect(actions).toContain('ATTENDANCE_UPDATED');
    expect(actions).toContain('ATTENDANCE_MARKED');
  }, 60_000);

  it('aggregates published-slot attendance statuses for faculty and HOD low-attendance views', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const { todayStr, hodTok, fac1Tok, fac2Tok, stu1Tok } =
      await provisionB4aAttendanceScenario(prisma, app, tag, cleanupEmails, cleanupDeptCodes);
    const sessions = await request(app)
      .get(`/api/v1/attendance/today-sessions?date=${todayStr}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(200);
    const slotId = sessions.body.sessions[0].slotId as string;
    const roster = await request(app)
      .get(`/api/v1/attendance/slots/${slotId}/roster?date=${todayStr}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(200);
    const students = roster.body.rows as Array<{ studentId: string; rollNumber: string }>;
    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        date: todayStr,
        records: students.map((student) => ({
          studentId: student.studentId,
          status: student.rollNumber.startsWith('S1-') ? 'onDuty' : 'absent',
        })),
      })
      .expect(200);

    const [facultyView, otherFacultyView, hodView] = await Promise.all([
      request(app).get('/api/v1/attendance/low-attendance')
        .set('Authorization', `Bearer ${fac1Tok}`).expect(200),
      request(app).get('/api/v1/attendance/low-attendance')
        .set('Authorization', `Bearer ${fac2Tok}`).expect(200),
      request(app).get('/api/v1/attendance/low-attendance')
        .set('Authorization', `Bearer ${hodTok}`).expect(200),
    ]);
    expect(facultyView.body.students).toHaveLength(1);
    expect(facultyView.body.students[0]).toMatchObject({
      rollNumber: `S2-${tag}`,
      attendedCount: 0,
      totalCount: 1,
      attendancePercent: 0,
      thresholdPercent: 75,
    });
    expect(otherFacultyView.body.students).toEqual([]);
    expect(hodView.body.students).toHaveLength(1);
    await request(app)
      .get('/api/v1/attendance/low-attendance')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(403);
  }, 60_000);
});
