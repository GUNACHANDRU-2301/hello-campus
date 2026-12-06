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

describe('Phase B5 Step 4a Neon PostgreSQL Announcements Dev Seed DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-seed-'));

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
    await cleanupB3Records(prisma, DEMO_CLEANUP_EMAILS, ['CS-DEMO'], uploadTmpDir);
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    await cleanupB3Records(prisma, DEMO_CLEANUP_EMAILS, ['CS-DEMO'], uploadTmpDir);
    await prisma.$disconnect();
  }, 30_000);

  it('seeds B5 announcements across class, department, and all audiences idempotently with authorized poster', async () => {
    await seedDevSampleData(prisma, 'DemoPass123!', uploadTmpDir);
    await seedDevSampleData(prisma, 'DemoPass123!', uploadTmpDir);

    const app = createApp({
      env: {
        ...buildB3TestEnv(testDbUrl),
        uploadDir: uploadTmpDir,
        maxUploadBytes: 5 * 1024 * 1024,
      },
    });
    const stuTok = await loginToken(app, 'student1.demo@campus.edu', 'DemoPass123!');

    const listRes = await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(200);
    const announcements = (
      listRes.body as {
        announcements: {
          id: string;
          title: string;
          audience: string;
          isPinned: boolean;
          images: { url: string }[];
        }[];
      }
    ).announcements;
    expect(announcements.length).toBeGreaterThanOrEqual(3);
    expect(announcements.map((a) => a.audience)).toEqual(
      expect.arrayContaining(['class', 'department', 'all'])
    );

    const hackathon = announcements.find((a) =>
      a.title.includes('Annual Campus Hackathon Registration Open')
    );
    expect(hackathon).toBeTruthy();
    expect(hackathon!.isPinned).toBe(true);
    expect(hackathon!.images).toHaveLength(1);

    const dl = await request(app)
      .get(hackathon!.images[0]!.url)
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(200);
    expect(dl.headers['content-type']).toMatch(/^image\/png/);
    expect(dl.headers['x-content-type-options']).toBe('nosniff');
  }, 120_000);
});
