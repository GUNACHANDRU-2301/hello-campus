import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import { createLocalDiskStorage } from '../../src/modules/files/localDiskStorage';
import { buildB4bAuthzTestStubs } from './b4b.authz.stubs';
import { TEST_ENV } from './testFixtures';

describe('Phase B4b Assignments, Materials & File Download Authorization API', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b4b-int-'));
  const storage = createLocalDiskStorage(tmpDir);
  const { ids, repos } = buildB4bAuthzTestStubs();

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const app = createApp({
    env: { ...TEST_ENV, uploadDir: tmpDir, maxUploadBytes: 256 },
    ...repos,
    storageProvider: storage,
  });

  const tok = (uid: string, roles: string[]) =>
    signAccessToken({ userId: uid, roles, tokenVersion: 0 }, TEST_ENV);

  it('rejects oversized uploads, unsafe payloads, magic-byte mismatches, and role escalation attempts', async () => {
    const fac1Tok = tok(ids.fac1User, ['FACULTY']);
    const stu1Tok = tok(ids.stu1User, ['STUDENT']);

    await request(app)
      .post('/api/v1/materials')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .attach('file', Buffer.from('%PDF-1.4\nok'), 'n.pdf')
      .field('title', 'Hack')
      .field('courseCode', 'CS101')
      .expect(403);

    await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .field('title', 'Student Escalation')
      .field('description', 'Should fail')
      .field('dueAtIso', new Date(Date.now() + 86_400_000).toISOString())
      .field('classOrCourseCode', 'CS101')
      .expect(403);

    await request(app)
      .get('/api/v1/assignments/pending-reviews')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(403);

    await request(app)
      .post(`/api/v1/assignments/${ids.asgA}/submit`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach('file', Buffer.from('%PDF-1.4\nok'), 'fac.pdf')
      .expect(403);

    await request(app)
      .post('/api/v1/materials')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach('file', Buffer.alloc(300, 0x41), 'too-big.txt')
      .field('title', 'Oversized')
      .field('courseCode', 'CS101')
      .expect(413);

    await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach('file', Buffer.from([0x4d, 0x5a, 0x90, 0x00]), 'malware.pdf')
      .field('title', 'Bad File')
      .field('description', 'Attempt bad file')
      .field('dueAtIso', new Date(Date.now() + 86_400_000).toISOString())
      .field('classOrCourseCode', 'CS101')
      .expect(400);

    await request(app)
      .post('/api/v1/materials')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach(
        'file',
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
        'disguised.pdf'
      )
      .field('title', 'Magic Mismatch')
      .field('courseCode', 'CS101')
      .expect(400);
  });

  it('blocks other faculty from touching assignment and students from reading foreign files/threads', async () => {
    const stu1Tok = tok(ids.stu1User, ['STUDENT']);
    const stu2Tok = tok(ids.stu2User, ['STUDENT']);
    const fac2Tok = tok(ids.fac2User, ['FACULTY']);

    await request(app)
      .get(`/api/v1/assignments/${ids.asgA}/submissions`)
      .set('Authorization', `Bearer ${fac2Tok}`)
      .expect(403);

    await request(app)
      .get(`/api/v1/assignments/${ids.asgA}/comments?studentId=${randomUUID()}`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(403);

    await request(app).get(`/api/v1/files/${ids.subFileId}/download`).expect(401);
    await request(app)
      .get(`/api/v1/files/${ids.subFileId}/download`)
      .set('Authorization', `Bearer ${stu2Tok}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${ids.matFileId}/download`)
      .set('Authorization', `Bearer ${stu2Tok}`)
      .expect(403);
  });

  it('creates content by classId and subject title without relying on a removed course code', async () => {
    const fac1Tok = tok(ids.fac1User, ['FACULTY']);
    const assignment = await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        title: 'Subject-targeted task',
        description: 'Created for the chosen class subject.',
        dueAtIso: new Date(Date.now() + 86_400_000).toISOString(),
        classId: ids.clsA,
        subjectTitle: 'Algo',
      })
      .expect(201);
    expect(assignment.body.assignment).toMatchObject({
      classId: ids.clsA,
      courseTitle: 'Algo',
    });

    const assignmentB = await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        title: 'Subject-targeted task B',
        description: 'Created for second class teaching same subject.',
        dueAtIso: new Date(Date.now() + 86_400_000).toISOString(),
        classId: ids.clsB,
        subjectTitle: 'Algo',
      })
      .expect(201);
    expect(assignmentB.body.assignment).toMatchObject({
      classId: ids.clsB,
      courseTitle: 'Algo',
    });

    const material = await request(app)
      .post('/api/v1/materials')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach('file', Buffer.from('%PDF-1.4\nvalid'), 'notes.pdf')
      .field('title', 'Subject-targeted notes')
      .field('classId', ids.clsA)
      .field('subjectTitle', 'Algo')
      .expect(201);
    expect(material.body.material).toMatchObject({
      classId: ids.clsA,
      courseTitle: 'Algo',
    });

    const materialB = await request(app)
      .post('/api/v1/materials')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach('file', Buffer.from('%PDF-1.4\nvalid'), 'notes-b.pdf')
      .field('title', 'Subject-targeted notes B')
      .field('classId', ids.clsB)
      .field('subjectTitle', 'Algo')
      .expect(201);
    expect(materialB.body.material).toMatchObject({
      classId: ids.clsB,
      courseTitle: 'Algo',
    });

    await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({
        title: 'Ambiguous task',
        description: 'Without classId when teaching two classes.',
        dueAtIso: new Date(Date.now() + 86_400_000).toISOString(),
        subjectTitle: 'Algo',
      })
      .expect(400);
  });
});
