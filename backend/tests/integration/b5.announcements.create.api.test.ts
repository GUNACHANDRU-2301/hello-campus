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

describe('Batch 3 Announcements Scoped Creation, Validation & Anti-Spoofing API', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b5-create-'));
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('enforces creation scope, HTTPS/image guardrails, and ignores spoofed client IDs', async () => {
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
    const fac1 = bearer(ids.fac1User, ['FACULTY']);
    const hodA = bearer(ids.hodAUser, ['DEPARTMENT_ADMIN']);
    const cAdmin = bearer(ids.collegeAdminUser, ['COLLEGE_ADMIN']);
    const sAdmin = bearer(ids.superAdminUser, ['SUPER_ADMIN']);

    // Student cannot create; Faculty cannot create for unassigned class, department, or college
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', stu1)
      .send({ title: 'Nope', body: 'Student blocked', audience: 'all' })
      .expect(403);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', fac1)
      .send({
        title: 'Other Class',
        body: 'Unassigned',
        audience: 'class',
        targetClassId: ids.clsB,
      })
      .expect(403);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', fac1)
      .send({
        title: 'Dept Post',
        body: 'Not HOD',
        audience: 'department',
        targetDepartmentId: ids.deptA,
      })
      .expect(403);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', fac1)
      .send({ title: 'All Post', body: 'Not Admin', audience: 'all' })
      .expect(403);

    // HOD own dept OK, other dept and college-wide forbidden
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .send({
        title: 'CSE Seminar',
        body: 'Mandatory seminar at 2pm',
        audience: 'department',
        targetDepartmentId: ids.deptA,
      })
      .expect(201);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .send({
        title: 'ECE Seminar',
        body: 'Wrong dept',
        audience: 'department',
        targetDepartmentId: ids.deptB,
      })
      .expect(403);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', hodA)
      .send({ title: 'College Wide', body: 'HOD blocked', audience: 'all' })
      .expect(403);

    // College Admin & Super Admin college-wide creation succeed
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', cAdmin)
      .send({
        title: 'Holiday Notice',
        body: 'College closed Friday',
        audience: 'all',
        isPinned: true,
      })
      .expect(201);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', sAdmin)
      .send({ title: 'System Audit', body: 'Scheduled maintenance', audience: 'all' })
      .expect(201);

    // Reject http:// link, spoofed PNG bytes, and >3 images
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', cAdmin)
      .send({
        title: 'Bad URL',
        body: 'Unsafe link',
        audience: 'all',
        registrationUrl: 'http://campus.edu/rsvp',
      })
      .expect(400);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', fac1)
      .field('title', 'Spoofed Image')
      .field('body', 'Fake PNG bytes')
      .field('audience', 'class')
      .field('targetClassId', ids.clsA)
      .attach('images', Buffer.from('%PDF-1.7\n'), 'fake.png')
      .expect(400);
    const png = buildTinyPngBuffer();
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', fac1)
      .field('title', 'Too Many')
      .field('body', 'Four images rejected')
      .field('audience', 'class')
      .field('targetClassId', ids.clsA)
      .attach('images', png, '1.png')
      .attach('images', png, '2.png')
      .attach('images', png, '3.png')
      .attach('images', png, '4.png')
      .expect(400);

    // Spoofed authorUserId is ignored; server binds authenticated faculty author + saves image
    const okRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', fac1)
      .field('title', 'DBMS Hackathon')
      .field('body', 'Register before Friday!')
      .field('audience', 'class')
      .field('targetClassId', ids.clsA)
      .field('authorUserId', ids.superAdminUser)
      .field('eventTitle', 'DBMS Hack')
      .field('registrationUrl', 'https://events.campus.edu/dbms')
      .attach('images', png, 'flyer.png')
      .expect(201);
    const body = okRes.body as {
      announcement: { authorUserId: string; images: unknown[]; editedAtIso: string | null };
    };
    expect(body.announcement.authorUserId).toBe(ids.fac1User);
    expect(body.announcement.images).toHaveLength(1);
    expect(body.announcement.editedAtIso).toBeNull();
  });
});
