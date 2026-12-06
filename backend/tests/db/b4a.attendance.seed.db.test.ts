import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { seedDevSampleData } from '../../prisma/seedDev';
import { createApp } from '../../src/app';
import {
  DEMO_CLEANUP_EMAILS,
  buildB3TestEnv,
  cleanupB3Records,
  loadSafeTestUrl,
  loginToken,
} from './b3.db.helpers';

describe('Phase B4a Neon PostgreSQL Attendance Dev Seed DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b4a-seed-'));

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    await cleanupB3Records(prisma, DEMO_CLEANUP_EMAILS, ['CS-DEMO'], uploadTmpDir);
    await prisma.$disconnect();
  }, 30_000);

  it('seeds demo attendance numbers idempotently via seedDevSampleData', async () => {
    await seedDevSampleData(prisma, 'DemoPass123!', uploadTmpDir);
    await seedDevSampleData(prisma, 'DemoPass123!', uploadTmpDir);

    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const stuTok = await loginToken(app, 'student1.demo@campus.edu', 'DemoPass123!');
    const summaryRes = await request(app)
      .get('/api/v1/attendance/me/summary')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(200);

    expect(summaryRes.body.totalConducted).toBe(8);
    expect(summaryRes.body.totalAttended).toBe(6);
    expect(summaryRes.body.overallPercentage).toBe(75);
    expect(summaryRes.body.thresholdPercent).toBe(75);
    expect(summaryRes.body.subjects).toHaveLength(2);
  }, 120_000);
});
