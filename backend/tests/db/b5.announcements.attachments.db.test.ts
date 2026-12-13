import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { createApp } from '../../src/app';
import { MAX_ANNOUNCEMENT_ATTACHMENT_BYTES } from '../../src/modules/files/announcementAttachmentValidator';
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
import { provisionB4aAttendanceScenario } from './b4a.db.helpers';

interface AttachmentAnnRes {
  announcement: {
    id: string;
    targetClassIds: string[];
    images: { fileId: string }[];
    attachments: { id: string; fileId: string; fileName: string; downloadUrl: string }[];
  };
}

function makePdfBuffer(): Buffer {
  return Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
}

describe('Announcement File Attachments & HOD Multi-Class Neon DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const cleanupAnnIds: string[] = [];
  const cleanupFileIds: string[] = [];
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-att-db-'));

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    if (cleanupAnnIds.length > 0) {
      await prisma.announcement
        .deleteMany({ where: { id: { in: cleanupAnnIds } } })
        .catch(() => {});
    }
    if (cleanupFileIds.length > 0) {
      await prisma.storedFile
        .deleteMany({ where: { id: { in: cleanupFileIds } } })
        .catch(() => {});
    }
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  it('persists multi-class HOD announcements with attachments, notifies cohort, enforces 403/404, and cleans up', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({
      env: { ...buildB3TestEnv(testDbUrl), uploadDir: uploadTmpDir },
    });
    const { cls, hodTok, stu1Tok } = await provisionB4aAttendanceScenario(
      prisma,
      app,
      tag,
      cleanupEmails,
      cleanupDeptCodes
    );
    const deptA = await prisma.department.findFirstOrThrow({
      where: { code: cleanupDeptCodes[0]! },
    });
    const saTok = await loginToken(app, `b4a-sa-${tag}@campus.edu`, 'B4aSuperAdmin!Password123');
    const clsA2 = await createClass(app, saTok, deptA.id, `B${tag.slice(-3)}`, 'Second Class A2');

    const deptBCode = `DB${tag.slice(-4)}`;
    cleanupDeptCodes.push(deptBCode);
    const deptB = await createDept(app, saTok, deptBCode, `Other Dept ${tag}`);
    const clsB = await createClass(app, saTok, deptB.id, 'B1', 'Other Dept Class');
    const stuOtherEmail = `stu-other-${tag}@campus.edu`;
    cleanupEmails.push(stuOtherEmail);
    await provisionAccount(app, saTok, {
      accountType: 'STUDENT',
      email: stuOtherEmail,
      fullName: 'Other Dept Student',
      password: 'Student!Password123',
      rollNumber: `R${tag}`,
      dateOfBirth: '2004-04-04',
      departmentId: deptB.id,
      classId: clsB.id,
    });
    const stuOtherTok = await loginToken(app, stuOtherEmail, '04042004');

    // HOD cannot publish to other department's class, oversize file, or spoofed PDF
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({
        title: 'Blocked Cross Dept',
        body: 'Other dept class not allowed',
        audience: 'class',
        targetClassIds: [cls.id, clsB.id],
      })
      .expect(403);

    const over10Mb = Buffer.alloc(MAX_ANNOUNCEMENT_ATTACHMENT_BYTES + 1);
    makePdfBuffer().copy(over10Mb, 0);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${hodTok}`)
      .field('title', 'Too Big PDF')
      .field('body', 'Should fail 413')
      .field('audience', 'department')
      .field('targetDepartmentId', deptA.id)
      .attach('attachments', over10Mb, 'too-big.pdf')
      .expect(413);

    // HOD publishes multi-class announcement in own dept with carousel PNG + PDF attachment
    const createRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${hodTok}`)
      .field('title', `HOD Circular ${tag}`)
      .field('body', 'Read attached exam rules.')
      .field('audience', 'class')
      .field('targetClassIds', JSON.stringify([cls.id, clsA2.id]))
      .attach('images', buildTinyPngBuffer(), 'banner.png')
      .attach('attachments', makePdfBuffer(), 'exam-rules.pdf')
      .expect(201);

    const created = (createRes.body as AttachmentAnnRes).announcement;
    cleanupAnnIds.push(created.id);
    created.images.forEach((i) => cleanupFileIds.push(i.fileId));
    created.attachments.forEach((a) => cleanupFileIds.push(a.fileId));
    expect(created.targetClassIds.sort()).toEqual([cls.id, clsA2.id].sort());
    expect(created.attachments).toHaveLength(1);

    const dlUrl = created.attachments[0]!.downloadUrl;
    const dlOk = await request(app)
      .get(dlUrl)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    expect(dlOk.headers['x-content-type-options']).toBe('nosniff');

    await request(app)
      .get(dlUrl)
      .set('Authorization', `Bearer ${stuOtherTok}`)
      .expect(403);

    const [targetRows, attRows, outboxCount] = await Promise.all([
      prisma.announcementTargetClass.count({ where: { announcementId: created.id } }),
      prisma.announcementAttachment.count({ where: { announcementId: created.id } }),
      prisma.pushDeliveryOutbox.count({ where: { targetId: created.id } }),
    ]);
    expect(targetRows).toBe(2);
    expect(attRows).toBe(1);
    expect(outboxCount).toBeGreaterThanOrEqual(1);

    await request(app)
      .delete(`/api/v1/announcements/${created.id}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(204);
    await request(app).get(dlUrl).set('Authorization', `Bearer ${saTok}`).expect(404);
  }, 180_000);
});
