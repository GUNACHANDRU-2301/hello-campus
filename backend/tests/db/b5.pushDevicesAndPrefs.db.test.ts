import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { createApp } from '../../src/app';
import { buildB3TestEnv, cleanupB3Records, loadSafeTestUrl } from './b3.db.helpers';
import { provisionB4aAttendanceScenario } from './b4a.db.helpers';

describe('Phase 1 Neon PostgreSQL FCM Device Tokens & Preferences DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-fcm-db-'));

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

  it('persists FCM device tokens, enforces cross-user unregister 403, updates preferences, and queues outbox rows', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({ env: { ...buildB3TestEnv(testDbUrl), uploadDir: uploadTmpDir } });
    const { cls, fac1Tok, stu1Tok, stu2Tok } = await provisionB4aAttendanceScenario(
      prisma,
      app,
      tag,
      cleanupEmails,
      cleanupDeptCodes
    );

    const token1 = `fcm-db-tok-1-${tag}`;
    const token2 = `fcm-db-tok-2-${tag}`;

    await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .send({ token: token1, platform: 'android', deviceLabel: 'Student Phone' })
      .expect(200);

    // Cross-user unregister rejected with 403
    await request(app)
      .post('/api/v1/notifications/devices/unregister')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .send({ token: token1 })
      .expect(403);

    // Reassigning token1 to Student 2 moves userId in DB
    await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .send({ token: token1, platform: 'android' })
      .expect(200);

    const stu2User = await prisma.user.findUniqueOrThrow({
      where: { email: `b4a-stu2-${tag}@campus.edu` },
      select: { id: true },
    });
    const row = await prisma.fcmDeviceToken.findUniqueOrThrow({ where: { token: token1 } });
    expect(row.userId).toBe(stu2User.id);
    expect(row.isActive).toBe(true);

    // Refresh to token2 & unregister
    await request(app)
      .post('/api/v1/notifications/devices/refresh')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .send({ token: token2, previousToken: token1, platform: 'android' })
      .expect(200);
    const oldRow = await prisma.fcmDeviceToken.findUniqueOrThrow({ where: { token: token1 } });
    expect(oldRow.isActive).toBe(false);

    // Preferences PUT & GET + opt-out prevents announcement outbox row for Student 2
    await request(app)
      .put('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .send({ announcements: false, assignments: true, timetableAndAttendance: true })
      .expect(200);
    const prefRes = await request(app)
      .get('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .expect(200);
    expect(prefRes.body).toEqual({
      announcements: false,
      assignments: true,
      timetableAndAttendance: true,
    });

    // Announcement queues outbox row for Student 1 (opted in) but not Student 2 (opted out)
    const annRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        title: `FCM Outbox ${tag}`,
        body: 'Verify outbox enqueue.',
        audience: 'class',
        targetClassId: cls.id,
      })
      .expect(201);
    const annId = (annRes.body as { announcement: { id: string } }).announcement.id;
    const stu1User = await prisma.user.findUniqueOrThrow({
      where: { email: `b4a-stu1-${tag}@campus.edu` },
      select: { id: true },
    });
    const outboxRows = await prisma.pushDeliveryOutbox.findMany({
      where: { dedupeKey: `ann:${annId}` },
    });
    const outboxUserIds = outboxRows.map((o) => o.userId);
    expect(outboxUserIds).toContain(stu1User.id);
    expect(outboxUserIds).not.toContain(stu2User.id);
    expect(outboxRows.every((o) => o.status === 'PENDING')).toBe(true);
  }, 120_000);
});
