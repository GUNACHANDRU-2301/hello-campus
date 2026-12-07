import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { createApp } from '../../src/app';
import {
  B3_SAMPLE_CONFIG,
  buildB3TestEnv,
  cleanupB3Records,
  loadSafeTestUrl,
  saveDraft,
} from './b3.db.helpers';
import { provisionB4aAttendanceScenario } from './b4a.db.helpers';

interface NotifListPayload {
  notifications: {
    id: string;
    targetKind: string;
    targetId?: string;
    isUnread: boolean;
    title: string;
    body: string;
  }[];
  unreadCount: number;
  nextCursor: string | null;
}

describe('Phase B5 Step 4b Neon PostgreSQL Notifications & Transactional Hooks DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-notif-db-'));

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

  it('writes batched notifications in-transaction for announcement, assignment, attendance, timetable and blocks cross-user reads', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: { ...buildB3TestEnv(testDbUrl), uploadDir: uploadTmpDir } });
    const { cls, todayStr, hodTok, fac1Tok, stu1Tok, stu2Tok } =
      await provisionB4aAttendanceScenario(prisma, app, tag, cleanupEmails, cleanupDeptCodes);

    const [fac1Prof, stu1Prof, stu2Prof] = await Promise.all([
      prisma.facultyProfile.findFirstOrThrow({
        where: { staffId: `F1-${tag}` },
        select: { id: true },
      }),
      prisma.studentProfile.findFirstOrThrow({
        where: { rollNumber: `S1-${tag}` },
        select: { id: true },
      }),
      prisma.studentProfile.findFirstOrThrow({
        where: { rollNumber: `S2-${tag}` },
        select: { id: true },
      }),
    ]);

    // 1. Timetable published hook (v2)
    await request(app)
      .put(`/api/v1/timetables/classes/${cls.id}/config`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(B3_SAMPLE_CONFIG)
      .expect(200);
    const draft = await saveDraft(app, hodTok, cls.id, [
      {
        dayOrder: 1,
        periodNumber: 1,
        periodSpan: 1,
        slotType: 'THEORY',
        courseCode: 'CS401',
        courseTitle: 'Distributed Systems',
        room: 'R101',
        facultyIds: [fac1Prof.id],
      },
    ]);
    await request(app)
      .post(`/api/v1/timetables/${draft!.id}/publish`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(200);

    // 2. Announcement published hook (class audience)
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        title: `Notice ${tag}`,
        body: 'Bring assignment sheet.',
        audience: 'class',
        targetClassId: cls.id,
      })
      .expect(201);

    // 3. Assignment created hook
    await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        title: `Lab ${tag}`,
        description: 'Submit PDF.',
        dueAtIso: new Date(Date.now() + 86_400_000).toISOString(),
        classOrCourseCode: 'CS401',
      })
      .expect(201);

    // 4. Attendance marked hook
    const sess = await request(app)
      .get(`/api/v1/attendance/today-sessions?date=${todayStr}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(200);
    const slotId = (sess.body as { sessions: { slotId: string }[] }).sessions[0]!.slotId;
    await request(app)
      .post(`/api/v1/attendance/slots/${slotId}/submit`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        date: todayStr,
        records: [
          { studentId: stu1Prof.id, status: 'present' },
          { studentId: stu2Prof.id, status: 'absent' },
        ],
      })
      .expect(200);

    // Student 1 receives all 4 event kinds; Student 2 has own 4; pagination returns 2 + 2
    const page1 = await request(app)
      .get('/api/v1/notifications?limit=2')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    const p1 = page1.body as NotifListPayload;
    expect(p1.unreadCount).toBe(4);
    expect(p1.notifications).toHaveLength(2);
    expect(p1.nextCursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/api/v1/notifications?limit=2&cursor=${p1.nextCursor}`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    const allStu1 = [...p1.notifications, ...(page2.body as NotifListPayload).notifications];
    expect(allStu1.map((n) => n.targetKind).sort()).toEqual([
      'announcement',
      'assignment',
      'attendance',
      'timetable',
    ]);

    // Cross-user mark-read blocked (403); own mark-read + mark-all leave Student 2's unreadCount intact
    await request(app)
      .post(`/api/v1/notifications/${allStu1[0]!.id}/read`)
      .set('Authorization', `Bearer ${stu2Tok}`)
      .expect(403);
    await request(app)
      .post(`/api/v1/notifications/${allStu1[0]!.id}/read`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(204);
    const markAll = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    expect((markAll.body as { updatedCount: number }).updatedCount).toBe(3);

    const stu2After = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .expect(200);
    expect((stu2After.body as NotifListPayload).unreadCount).toBe(4);
  }, 120_000);
});
