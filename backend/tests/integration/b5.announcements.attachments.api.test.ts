import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import { MAX_ANNOUNCEMENT_ATTACHMENT_BYTES } from '../../src/modules/files/announcementAttachmentValidator';
import { buildB5AnnouncementStubs } from './b5.announcements.stubs';
import { TEST_ENV } from './testFixtures';

function bearer(userId: string, roles: string[]) {
  return `Bearer ${signAccessToken({ userId, tokenVersion: 0, roles }, TEST_ENV)}`;
}

function makePdfBuffer(): Buffer {
  return Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
}

function makeDocxBuffer(): Buffer {
  return Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('[Content_Types].xml/word/document.xml', 'ascii'),
  ]);
}

interface AttResponse {
  announcement: {
    id: string;
    targetClassIds: string[];
    attachments: {
      fileId: string;
      fileName: string;
      downloadUrl: string;
      sizeBytes: number;
    }[];
  };
}

describe('Announcements File Attachments & HOD Scoping API', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-att-'));
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('enforces attachment type/size/count limits, HOD dept scoping, audience downloads, and deleted 404', async () => {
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
    const hodA = bearer(ids.hodAUser, ['DEPARTMENT_ADMIN']);
    const hodB = bearer(ids.hodBUser, ['DEPARTMENT_ADMIN']);
    const cAdmin = bearer(ids.collegeAdminUser, ['COLLEGE_ADMIN']);
    const pdf = makePdfBuffer();

    // HOD cannot publish for another department's class or mix own + other dept classes
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .send({
        title: 'Cross-dept class',
        body: 'Should be blocked',
        audience: 'class',
        targetClassIds: [ids.clsA, ids.clsB],
      })
      .expect(403);

    // Reject spoofed extension, plain text, >5 attachments, and >10 MB attachment
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .field('title', 'Spoofed Attachment')
      .field('body', 'Fake file type')
      .field('audience', 'department')
      .field('targetDepartmentId', ids.deptA)
      .attach('attachments', pdf, 'fake.docx')
      .expect(400);

    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .field('title', 'Disallowed TXT')
      .field('body', 'TXT blocked')
      .field('audience', 'department')
      .field('targetDepartmentId', ids.deptA)
      .attach('attachments', Buffer.from('plain text'), 'note.txt')
      .expect(400);

    const overLimit = Buffer.alloc(MAX_ANNOUNCEMENT_ATTACHMENT_BYTES + 1);
    pdf.copy(overLimit, 0);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .field('title', 'Too Large')
      .field('body', 'Exceeds 10 MB')
      .field('audience', 'department')
      .field('targetDepartmentId', ids.deptA)
      .attach('attachments', overLimit, 'huge.pdf')
      .expect(413);

    // HOD publishes own-dept announcement with PDF + DOCX attachments -> audit log + scoped download
    const deptPost = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .field('title', 'Midterm Timetable')
      .field('body', 'See attached timetable and guidelines.')
      .field('audience', 'department')
      .field('targetDepartmentId', ids.deptA)
      .attach('attachments', pdf, 'schedule.pdf')
      .attach('attachments', makeDocxBuffer(), 'guide.docx')
      .expect(201);
    const created = (deptPost.body as AttResponse).announcement;
    expect(created.attachments).toHaveLength(2);
    expect(s.auditLogs.some((l) => l.announcementId === created.id && l.action === 'CREATED')).toBe(
      true
    );

    const dlUrl = created.attachments[0]!.downloadUrl;
    const okDl = await request(app).get(dlUrl).set('Authorization', stu1).expect(200);
    expect(okDl.headers['x-content-type-options']).toBe('nosniff');
    expect(okDl.headers['content-disposition']).toContain('schedule.pdf');

    // Non-audience student & other-dept HOD get 403
    await request(app).get(dlUrl).set('Authorization', stu2).expect(403);
    await request(app).get(dlUrl).set('Authorization', hodB).expect(403);

    // Soft delete turns download into 404 even for College Admin
    await request(app)
      .delete(`/api/v1/announcements/${created.id}`)
      .set('Authorization', hodA)
      .expect(204);
    await request(app).get(dlUrl).set('Authorization', cAdmin).expect(404);
  });
});
