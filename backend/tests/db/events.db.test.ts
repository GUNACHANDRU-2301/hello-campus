import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { createApp } from '../../src/app';
import { buildTinyPngBuffer } from '../integration/b5.files.stubs';
import {
  buildB3TestEnv,
  cleanupB3Records,
  createClass,
  createDept,
  loadSafeTestUrl,
  loginToken,
  provisionAccount,
} from './b3.db.helpers';

function makePdfBuffer(): Buffer {
  return Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
}

describe('Campus Events Neon PostgreSQL DB Tests (Phase 2F-1)', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const cleanupEventIds: string[] = [];
  const cleanupFileIds: string[] = [];
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-events-db-'));

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    if (cleanupEventIds.length > 0) {
      await prisma.campusEvent.deleteMany({ where: { id: { in: cleanupEventIds } } }).catch(() => {});
    }
    if (cleanupFileIds.length > 0) {
      await prisma.storedFile.deleteMany({ where: { id: { in: cleanupFileIds } } }).catch(() => {});
    }
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  it('persists events with attachments, concurrency guard, class/dept visibility shrink cleanup, and deduplicated notifications', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: { ...buildB3TestEnv(testDbUrl), uploadDir: uploadTmpDir } });

    const saEmail = `ev-sa-${tag}@campus.edu`;
    const hodEmail = `ev-hod-${tag}@campus.edu`;
    const hodBEmail = `ev-hodb-${tag}@campus.edu`;
    const facEmail = `ev-fac-${tag}@campus.edu`;
    const stuAEmail = `ev-stua-${tag}@campus.edu`;
    const stuBEmail = `ev-stub-${tag}@campus.edu`;
    cleanupEmails.push(saEmail, hodEmail, hodBEmail, facEmail, stuAEmail, stuBEmail);

    const { seedRbacAndSuperAdmin } = await import('../../prisma/seed');
    await seedRbacAndSuperAdmin(prisma, {
      email: saEmail,
      password: 'EventSuperAdmin!123',
      fullName: 'Event SA',
    });
    const saTok = await loginToken(app, saEmail, 'EventSuperAdmin!123');

    const [dCodeA, dCodeB] = [`EVA${tag}`, `EVB${tag}`];
    cleanupDeptCodes.push(dCodeA, dCodeB);
    const [deptA, deptB] = await Promise.all([
      createDept(app, saTok, dCodeA, 'Events Dept A'),
      createDept(app, saTok, dCodeB, 'Events Dept B'),
    ]);
    const [clsA, clsB] = await Promise.all([
      createClass(app, saTok, deptA.id, `ECA${tag}`, 'Event Class A'),
      createClass(app, saTok, deptB.id, `ECB${tag}`, 'Event Class B'),
    ]);

    const [hodUser, , , stuAUser, stuBUser] = await Promise.all([
      provisionAccount(app, saTok, {
        accountType: 'DEPARTMENT_ADMIN',
        departmentId: deptA.id,
        email: hodEmail,
        fullName: 'HOD A',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'DEPARTMENT_ADMIN',
        departmentId: deptB.id,
        email: hodBEmail,
        fullName: 'HOD B',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'FACULTY',
        departmentIds: [deptA.id],
        staffId: `EVF-${tag}`,
        initials: 'EF',
        designation: 'Prof',
        email: facEmail,
        fullName: 'Event Faculty',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: deptA.id,
        classId: clsA.id,
        rollNumber: `EVA-${tag}`,
        dateOfBirth: '2004-05-14',
        email: stuAEmail,
        fullName: 'Student A',
      }),
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: deptB.id,
        classId: clsB.id,
        rollNumber: `EVB-${tag}`,
        dateOfBirth: '2004-06-15',
        email: stuBEmail,
        fullName: 'Student B',
      }),
    ]);

    const [hodTok, hodBTok, facTok, stuATok, stuBTok] = await Promise.all([
      loginToken(app, hodEmail, 'Password123!'),
      loginToken(app, hodBEmail, 'Password123!'),
      loginToken(app, facEmail, 'Password123!'),
      loginToken(app, stuAEmail, '14052004'),
      loginToken(app, stuBEmail, '15062004'),
    ]);

    // 1. HOD publishes Dept A event with poster & PDF attachment
    const createRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${hodTok}`)
      .field('title', 'Hackathon Finals')
      .field('description', 'All-day CSE coding finals')
      .field('category', 'workshop')
      .field('venue', 'Seminar Hall')
      .field('visibility', 'department')
      .field('targetDepartmentId', deptA.id)
      .field('startDate', '2026-12-25')
      .field('isAllDay', 'true')
      .field('publish', 'true')
      .attach('poster', buildTinyPngBuffer(), 'poster.png')
      .attach('attachments', makePdfBuffer(), 'schedule.pdf')
      .expect(201);

    const evtId = createRes.body.event.id as string;
    const posterFileId = createRes.body.event.poster.fileId as string;
    const attFileId = createRes.body.event.attachments[0].fileId as string;
    cleanupEventIds.push(evtId);
    cleanupFileIds.push(posterFileId, attFileId);

    // 2. Dept A student views & downloads poster/attachment; Dept B student & HOD B get 403
    await request(app)
      .get(`/api/v1/events/${evtId}`)
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(200);
    await request(app)
      .get(`/api/v1/files/${attFileId}/download`)
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(200);
    await request(app)
      .get(`/api/v1/events/${evtId}`)
      .set('Authorization', `Bearer ${stuBTok}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${attFileId}/download`)
      .set('Authorization', `Bearer ${stuBTok}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${posterFileId}/download`)
      .set('Authorization', `Bearer ${hodBTok}`)
      .expect(403);

    // Student A received deduplicated EVENT notification
    const stuANotifsBefore = await prisma.notification.findMany({
      where: { userId: stuAUser.id, targetKind: 'EVENT', targetId: evtId },
    });
    expect(stuANotifsBefore).toHaveLength(1);

    // 3. Visibility narrowed by College Admin from Dept A -> Class B: Student A loses access AND unread notifications are cleaned up
    await request(app)
      .patch(`/api/v1/events/${evtId}`)
      .set('Authorization', `Bearer ${saTok}`)
      .send({ visibility: 'class', targetClassIds: [clsB.id] })
      .expect(200);

    await request(app)
      .get(`/api/v1/events/${evtId}`)
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${attFileId}/download`)
      .set('Authorization', `Bearer ${stuATok}`)
      .expect(403);
    const stuANotifsAfter = await prisma.notification.findMany({
      where: { userId: stuAUser.id, targetKind: 'EVENT', targetId: evtId },
    });
    expect(stuANotifsAfter).toHaveLength(0);
    const stuBNotifs = await prisma.notification.findMany({
      where: { userId: stuBUser.id, targetKind: 'EVENT', targetId: evtId },
    });
    expect(stuBNotifs).toHaveLength(1);

    // 4. Faculty submits class/dept request -> concurrent HOD/SA approval -> [200, 409]
    const facEvt = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${facTok}`)
      .send({
        title: 'Faculty ML Talk',
        description: 'Dept A seminar',
        venue: 'Room 101',
        visibility: 'department',
        targetDepartmentId: deptA.id,
        startDate: '2026-12-26',
        startTime: '10:00',
        endTime: '12:00',
        submitForApproval: true,
      })
      .expect(201);
    const facEvtId = facEvt.body.event.id as string;
    cleanupEventIds.push(facEvtId);

    const [ap1, ap2] = await Promise.all([
      request(app).post(`/api/v1/events/${facEvtId}/approve`).set('Authorization', `Bearer ${hodTok}`),
      request(app).post(`/api/v1/events/${facEvtId}/approve`).set('Authorization', `Bearer ${saTok}`),
    ]);
    expect([ap1.status, ap2.status].sort((x, y) => x - y)).toEqual([200, 409]);

    // Postpone + Cancel + Audit History + Soft Delete (404 on file download)
    await request(app)
      .post(`/api/v1/events/${evtId}/postpone`)
      .set('Authorization', `Bearer ${saTok}`)
      .send({
        statusReason: 'Moved by one day',
        startDate: '2026-12-27',
        isAllDay: true,
      })
      .expect(200);
    await request(app)
      .post(`/api/v1/events/${evtId}/cancel`)
      .set('Authorization', `Bearer ${saTok}`)
      .send({ statusReason: 'Auditorium maintenance' })
      .expect(200);

    const hist = await request(app)
      .get(`/api/v1/events/${evtId}/history`)
      .set('Authorization', `Bearer ${saTok}`)
      .expect(200);
    const histBody = hist.body as { history: Array<{ action: string }> };
    expect(histBody.history.map((h) => h.action)).toEqual(
      expect.arrayContaining(['EVENT_PUBLISHED', 'EVENT_UPDATED', 'EVENT_POSTPONED', 'EVENT_CANCELLED'])
    );
    expect(hodUser.id).toBeTruthy();

    await request(app)
      .delete(`/api/v1/events/${evtId}`)
      .set('Authorization', `Bearer ${saTok}`)
      .expect(204);
    await request(app)
      .get(`/api/v1/files/${attFileId}/download`)
      .set('Authorization', `Bearer ${stuBTok}`)
      .expect(404);
  }, 180_000);
});
