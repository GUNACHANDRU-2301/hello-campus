import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import { buildB5AnnouncementStubs } from './b5.announcements.stubs';
import { buildTinyPngBuffer } from './b5.files.stubs';
import { TEST_ENV } from './testFixtures';

function bearer(userId: string, roles: string[]) {
  return `Bearer ${signAccessToken({ userId, tokenVersion: 0, roles }, TEST_ENV)}`;
}

interface AnnPayload {
  announcement: {
    id: string;
    isUnread: boolean;
    editedAtIso: string | null;
    isEdited: boolean;
    images: { fileId: string }[];
  };
}

describe('Batch 3 Announcements Visibility, Edited Indicator, Soft-Delete & Audit API', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-authz-'));
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('enforces role visibility, no-op vs real PATCH editedAt, soft-delete, and audit logs', async () => {
    const s = buildB5AnnouncementStubs(tmpDir);
    const app = createApp({
      env: { ...TEST_ENV, uploadDir: tmpDir },
      authRepo: s.authRepo,
      announcementsRepo: s.announcementsRepo,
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
    const sAdmin = bearer(ids.superAdminUser, ['SUPER_ADMIN']);

    const createdRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', fac1)
      .field('title', 'Class Test 1')
      .field('body', 'Covers units 1 and 2.')
      .field('audience', 'class')
      .field('targetClassId', ids.clsA)
      .attach('images', buildTinyPngBuffer(), 'syllabus.png')
      .expect(201);
    const created = createdRes.body as AnnPayload;
    const annId = created.announcement.id;
    const imgFileId = created.announcement.images[0]!.fileId;

    // Future scheduled announcement is visible only to author & Campus Admin
    const schedRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', sAdmin)
      .send({
        title: 'Future Exam Schedule',
        body: 'Publishes next hour.',
        audience: 'all',
        publishedAtIso: new Date(Date.now() + 3_600_000).toISOString(),
      })
      .expect(201);
    const schedId = (schedRes.body as AnnPayload).announcement.id;

    // Student 1 sees Class Test 1 (unread -> read) but not scheduled; Student 2 sees neither
    const stu1List = await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', stu1)
      .expect(200);
    const listBody = stu1List.body as { announcements: { id: string; isUnread: boolean }[] };
    expect(listBody.announcements.map((a) => a.id)).toEqual([annId]);
    expect(listBody.announcements[0]!.isUnread).toBe(true);
    await request(app)
      .post(`/api/v1/announcements/${annId}/read`)
      .set('Authorization', stu1)
      .expect(204);
    const detail = await request(app)
      .get(`/api/v1/announcements/${annId}`)
      .set('Authorization', stu1)
      .expect(200);
    expect((detail.body as AnnPayload).announcement.isUnread).toBe(false);

    await request(app).get(`/api/v1/announcements/${annId}`).set('Authorization', stu2).expect(403);
    await request(app)
      .get(`/api/v1/announcements/${schedId}`)
      .set('Authorization', stu1)
      .expect(403);
    await request(app)
      .get(`/api/v1/announcements/${schedId}`)
      .set('Authorization', sAdmin)
      .expect(200);
    await request(app).get(`/api/v1/announcements/${annId}`).set('Authorization', fac2).expect(403);
    await request(app).get(`/api/v1/announcements/${annId}`).set('Authorization', hodA).expect(200);
    await request(app).get(`/api/v1/announcements/${annId}`).set('Authorization', hodB).expect(403);

    // No-op PATCH does NOT set editedAt; real PATCH sets editedAt & logs UPDATED; other faculty blocked
    await request(app)
      .patch(`/api/v1/announcements/${annId}`)
      .set('Authorization', fac2)
      .send({ title: 'Hijack' })
      .expect(403);
    const noOpPatch = await request(app)
      .patch(`/api/v1/announcements/${annId}`)
      .set('Authorization', fac1)
      .send({ title: 'Class Test 1', body: 'Covers units 1 and 2.' })
      .expect(200);
    expect((noOpPatch.body as AnnPayload).announcement.editedAtIso).toBeNull();
    expect((noOpPatch.body as AnnPayload).announcement.isEdited).toBe(false);

    const realPatch = await request(app)
      .patch(`/api/v1/announcements/${annId}`)
      .set('Authorization', fac1)
      .send({ title: 'Class Test 1 (Revised)' })
      .expect(200);
    expect((realPatch.body as AnnPayload).announcement.editedAtIso).not.toBeNull();
    expect((realPatch.body as AnnPayload).announcement.isEdited).toBe(true);

    // Soft-delete hides announcement AND attached image download (404), logs SOFT_DELETED
    await request(app)
      .delete(`/api/v1/announcements/${annId}`)
      .set('Authorization', fac2)
      .expect(403);
    await request(app)
      .delete(`/api/v1/announcements/${annId}`)
      .set('Authorization', hodA)
      .expect(204);
    await request(app)
      .get(`/api/v1/announcements/${annId}`)
      .set('Authorization', sAdmin)
      .expect(404);
    await request(app)
      .get(`/api/v1/files/${imgFileId}/download`)
      .set('Authorization', stu1)
      .expect(404);
    expect(s.auditLogs.map((l) => l.action)).toContain('SOFT_DELETED');
  });
});
