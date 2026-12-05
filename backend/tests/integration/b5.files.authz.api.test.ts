import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import express from 'express';
import request from 'supertest';

import { createApp } from '../../src/app';
import { createErrorHandler } from '../../src/errors/errorHandler';
import { signAccessToken } from '../../src/lib/jwt';
import { createLogger } from '../../src/lib/logger';
import { createMultiFileUploadMiddleware } from '../../src/modules/files/uploadMiddleware';
import { buildB5FileDownloadStubs, buildTinyPngBuffer } from './b5.files.stubs';
import { TEST_ENV } from './testFixtures';

function bearer(userId: string, roles: string[]) {
  return `Bearer ${signAccessToken({ userId, tokenVersion: 0, roles }, TEST_ENV)}`;
}

describe('Batch 2 Announcement Image Access & Upload Guardrails API', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-batch2-'));
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('enforces audience visibility, soft-delete blocking, and role checks on announcement image downloads', async () => {
    const s = await buildB5FileDownloadStubs(tmpDir);
    const app = createApp({
      env: { ...TEST_ENV, uploadDir: tmpDir },
      authRepo: s.authRepo,
      filesRepo: s.filesRepo,
      storageProvider: s.storage,
    });

    const { ids } = s;
    const stu1 = bearer(ids.stu1User, ['STUDENT']);
    const stu2 = bearer(ids.stu2User, ['STUDENT']);
    const fac1 = bearer(ids.fac1User, ['FACULTY']);
    const fac2 = bearer(ids.fac2User, ['FACULTY']);
    const hodA = bearer(ids.hodAUser, ['DEPARTMENT_ADMIN']);
    const hodB = bearer(ids.hodBUser, ['DEPARTMENT_ADMIN']);
    const superAdmin = bearer(ids.superAdminUser, ['SUPER_ADMIN']);
    const collegeAdmin = bearer(ids.collegeAdminUser, ['COLLEGE_ADMIN']);
    const limited = bearer(ids.noAnnReadUser, ['STUDENT']);

    await request(app).get(`/api/v1/files/${ids.imgAllId}/download`).expect(401);
    await request(app)
      .get(`/api/v1/files/${ids.imgAllId}/download`)
      .set('Authorization', limited)
      .expect(403);

    const okRes = await request(app)
      .get(`/api/v1/files/${ids.imgClassAId}/download`)
      .set('Authorization', stu1)
      .expect(200);
    expect(okRes.headers['content-type']).toMatch(/^image\/png/);
    expect(okRes.headers['x-content-type-options']).toBe('nosniff');
    expect(okRes.headers['content-disposition']).toContain('attachment; filename="poster.png"');

    await request(app)
      .get(`/api/v1/files/${ids.imgDeptAId}/download`)
      .set('Authorization', stu1)
      .expect(200);
    await request(app)
      .get(`/api/v1/files/${ids.imgAllId}/download`)
      .set('Authorization', stu1)
      .expect(200);

    await request(app)
      .get(`/api/v1/files/${ids.imgClassAId}/download`)
      .set('Authorization', stu2)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${ids.imgDeptAId}/download`)
      .set('Authorization', stu2)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${ids.imgAllId}/download`)
      .set('Authorization', stu2)
      .expect(200);

    await request(app)
      .get(`/api/v1/files/${ids.imgClassAId}/download`)
      .set('Authorization', fac1)
      .expect(200);
    await request(app)
      .get(`/api/v1/files/${ids.imgClassAId}/download`)
      .set('Authorization', fac2)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${ids.imgDeptAId}/download`)
      .set('Authorization', fac2)
      .expect(403);

    await request(app)
      .get(`/api/v1/files/${ids.imgDeptAId}/download`)
      .set('Authorization', hodA)
      .expect(200);
    await request(app)
      .get(`/api/v1/files/${ids.imgDeptAId}/download`)
      .set('Authorization', hodB)
      .expect(403);

    await request(app)
      .get(`/api/v1/files/${ids.imgDeletedId}/download`)
      .set('Authorization', stu1)
      .expect(404);
    await request(app)
      .get(`/api/v1/files/${ids.imgDeletedId}/download`)
      .set('Authorization', hodA)
      .expect(404);
    await request(app)
      .get(`/api/v1/files/${ids.imgDeletedId}/download`)
      .set('Authorization', superAdmin)
      .expect(404);

    // Super Admin & College Admin can download non-deleted attachments (including scheduled/unpublished)
    await request(app)
      .get(`/api/v1/files/${ids.imgClassAId}/download`)
      .set('Authorization', superAdmin)
      .expect(200);
    await request(app)
      .get(`/api/v1/files/${ids.imgUnpublishedId}/download`)
      .set('Authorization', superAdmin)
      .expect(200);
    await request(app)
      .get(`/api/v1/files/${ids.imgUnpublishedId}/download`)
      .set('Authorization', collegeAdmin)
      .expect(200);

    // Non-authors (student/faculty/HOD) cannot download unpublished announcements
    await request(app)
      .get(`/api/v1/files/${ids.imgUnpublishedId}/download`)
      .set('Authorization', stu1)
      .expect(404);
    await request(app)
      .get(`/api/v1/files/${ids.imgUnpublishedId}/download`)
      .set('Authorization', hodA)
      .expect(404);
  });

  it('rejects >3 images (400) and >5MB images (413) in createMultiFileUploadMiddleware', async () => {
    const miniApp = express();
    miniApp.post(
      '/upload-test',
      createMultiFileUploadMiddleware('images', 3, 5 * 1024 * 1024),
      (_req, res) => {
        res.status(200).json({ ok: true });
      }
    );
    miniApp.use(createErrorHandler(createLogger(TEST_ENV)));

    const tiny = buildTinyPngBuffer();
    await request(miniApp)
      .post('/upload-test')
      .attach('images', tiny, '1.png')
      .attach('images', tiny, '2.png')
      .attach('images', tiny, '3.png')
      .attach('images', tiny, '4.png')
      .expect(400);

    const oversize = Buffer.alloc(5 * 1024 * 1024 + 10);
    tiny.copy(oversize, 0);
    await request(miniApp).post('/upload-test').attach('images', oversize, 'huge.png').expect(413);
  });
});
