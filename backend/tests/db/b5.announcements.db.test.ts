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
  loadSafeTestUrl,
  loginToken,
} from './b3.db.helpers';
import { provisionB4aAttendanceScenario } from './b4a.db.helpers';

interface AnnResponse {
  announcement: {
    id: string;
    isEdited: boolean;
    editedAtIso: string | null;
    images: { fileId: string }[];
  };
}

describe('Phase B5 Batch 3 Neon PostgreSQL Announcements DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const cleanupAnnIds: string[] = [];
  const cleanupFileIds: string[] = [];
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-db-'));

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    if (cleanupEmails.length > 0) {
      await prisma.announcement
        .deleteMany({ where: { authorUser: { email: { in: cleanupEmails } } } })
        .catch(() => {});
    }
    if (cleanupAnnIds.length > 0) {
      await prisma.announcement
        .deleteMany({ where: { id: { in: cleanupAnnIds } } })
        .catch(() => {});
    }
    if (cleanupFileIds.length > 0) {
      await prisma.storedFile.deleteMany({ where: { id: { in: cleanupFileIds } } }).catch(() => {});
    }
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  it('persists scoped announcements with images, editedAt, soft-delete, audit logs, and read receipts in Neon DB', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({
      env: {
        ...buildB3TestEnv(testDbUrl),
        uploadDir: uploadTmpDir,
        maxUploadBytes: 5 * 1024 * 1024,
      },
    });
    const { cls, hodTok, fac1Tok, fac2Tok, stu1Tok } = await provisionB4aAttendanceScenario(
      prisma,
      app,
      tag,
      cleanupEmails,
      cleanupDeptCodes
    );
    const dept = await prisma.department.findFirstOrThrow({
      where: { code: cleanupDeptCodes[0]! },
    });
    const saTok = await loginToken(app, `b4a-sa-${tag}@campus.edu`, 'B4aSuperAdmin!Password123');
    const clsOther = await createClass(app, saTok, dept.id, 'A2', 'Other Class A2');

    // Faculty 2 cannot post to unassigned class clsOther; Faculty 1 posts to cls with PNG + HTTPS link
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${fac2Tok}`)
      .send({
        title: 'Blocked',
        body: 'Not assigned',
        audience: 'class',
        targetClassId: clsOther.id,
      })
      .expect(403);

    const createRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .field('title', `B5 Lab Notice ${tag}`)
      .field('body', 'Bring lab record book tomorrow.')
      .field('audience', 'class')
      .field('targetClassId', cls.id)
      .field('eventTitle', 'Lab Viva')
      .field('registrationUrl', 'https://campus.edu/viva')
      .attach('images', buildTinyPngBuffer(), 'schedule.png')
      .expect(201);
    const createdAnn = (createRes.body as AnnResponse).announcement;
    const classAnnId = createdAnn.id;
    const imageFileId = createdAnn.images[0]!.fileId;
    cleanupAnnIds.push(classAnnId);
    cleanupFileIds.push(imageFileId);

    // HOD posts department announcement; cannot post college-wide
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ title: 'Blocked All', body: 'HOD cannot post all', audience: 'all' })
      .expect(403);

    const deptRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({
        title: `Dept Meet ${tag}`,
        body: 'Department review at 3pm',
        audience: 'department',
        targetDepartmentId: dept.id,
      })
      .expect(201);
    cleanupAnnIds.push((deptRes.body as AnnResponse).announcement.id);

    // Super Admin posts college-wide announcement
    const allRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${saTok}`)
      .send({
        title: `Campus Notice ${tag}`,
        body: 'Annual day registration opens',
        audience: 'all',
        isPinned: true,
      })
      .expect(201);
    cleanupAnnIds.push((allRes.body as AnnResponse).announcement.id);

    // Student reads class announcement & downloads attached PNG
    const stuList = await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .query({ search: tag })
      .expect(200);
    expect((stuList.body as { announcements: unknown[] }).announcements).toHaveLength(3);
    await request(app)
      .post(`/api/v1/announcements/${classAnnId}/read`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(204);
    const dl = await request(app)
      .get(`/api/v1/files/${imageFileId}/download`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    expect(dl.headers['x-content-type-options']).toBe('nosniff');

    // Other faculty cannot edit or delete Faculty 1's class announcement
    await request(app)
      .patch(`/api/v1/announcements/${classAnnId}`)
      .set('Authorization', `Bearer ${fac2Tok}`)
      .send({ title: 'Hijack' })
      .expect(403);

    // No-op PATCH preserves editedAt = null; real PATCH updates editedAt + creates UPDATED audit row
    const noOp = await request(app)
      .patch(`/api/v1/announcements/${classAnnId}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({ title: `B5 Lab Notice ${tag}` })
      .expect(200);
    expect((noOp.body as AnnResponse).announcement.editedAtIso).toBeNull();

    const realEdit = await request(app)
      .patch(`/api/v1/announcements/${classAnnId}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({ title: `B5 Lab Notice Revised ${tag}` })
      .expect(200);
    const realBody = (realEdit.body as AnnResponse).announcement;
    expect(realBody.isEdited).toBe(true);
    expect(realBody.editedAtIso).not.toBeNull();

    // Soft delete keeps DB row + SOFT_DELETED audit row while blocking API & image download
    await request(app)
      .delete(`/api/v1/announcements/${classAnnId}`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(204);
    await request(app)
      .get(`/api/v1/announcements/${classAnnId}`)
      .set('Authorization', `Bearer ${saTok}`)
      .expect(404);
    await request(app)
      .get(`/api/v1/files/${imageFileId}/download`)
      .set('Authorization', `Bearer ${saTok}`)
      .expect(404);

    const dbRow = await prisma.announcement.findUnique({ where: { id: classAnnId } });
    expect(dbRow?.deletedAt).not.toBeNull();
    const audits = await prisma.announcementAuditLog.findMany({
      where: { announcementId: classAnnId },
    });
    expect(audits.map((a) => a.action).sort()).toEqual([
      'ANNOUNCEMENT_CREATED',
      'ANNOUNCEMENT_SOFT_DELETED',
      'ANNOUNCEMENT_UPDATED',
    ]);
  }, 180_000);
});
