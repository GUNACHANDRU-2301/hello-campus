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
import { provisionB4aAttendanceScenario } from './b4a.db.helpers';

describe('Phase B4b Neon PostgreSQL Assignments, Materials & File Storage DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-b4b-db-'));

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  it('enforces class/faculty scoping, resubmit rules, late flag, private 1:1 threads, and authorized file downloads', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const app = createApp({
      env: { ...buildB3TestEnv(testDbUrl), uploadDir: uploadTmpDir, maxUploadBytes: 1024 * 1024 },
    });
    const { cls, fac1Tok, fac2Tok, stu1Tok, stu2Tok } = await provisionB4aAttendanceScenario(
      prisma,
      app,
      tag,
      cleanupEmails,
      cleanupDeptCodes
    );

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n', 'utf-8');

    // 1. Faculty 2 cannot create assignment for Faculty 1's course CS401
    await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac2Tok}`)
      .field('title', 'Unauthorized Task')
      .field('description', 'Should fail')
      .field('dueAtIso', new Date(Date.now() + 86_400_000).toISOString())
      .field('classOrCourseCode', 'CS401')
      .expect(403);

    // 2. Faculty 1 creates assignment with PDF brief + allowResubmission=true
    const createRes = await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach('file', pdfBytes, 'brief.pdf')
      .field('title', 'Consensus Lab')
      .field('description', 'Implement Raft leader election.')
      .field('dueAtIso', new Date(Date.now() + 86_400_000).toISOString())
      .field('classId', cls.id)
      .field('subjectTitle', 'Distributed Systems')
      .field('allowResubmission', 'true')
      .expect(201);
    const asgId = createRes.body.assignment.id as string;
    const briefUrl = createRes.body.assignment.attachment.downloadUrl as string;

    // 3. Faculty 2 cannot touch Faculty 1's assignment submissions or comments
    await request(app)
      .get(`/api/v1/assignments/${asgId}/submissions`)
      .set('Authorization', `Bearer ${fac2Tok}`)
      .expect(403);

    // 4. Student 1 downloads brief cleanly (200), submits twice (single row replaced cleanly)
    await request(app).get(briefUrl).set('Authorization', `Bearer ${stu1Tok}`).expect(200);

    const sub1Res = await request(app)
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .attach('file', pdfBytes, 'attempt1.pdf')
      .expect(200);
    expect(sub1Res.body.assignment.status).toBe('submitted');
    expect(sub1Res.body.assignment.isLate).toBe(false);

    const sub2Res = await request(app)
      .post(`/api/v1/assignments/${asgId}/submit`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .attach('file', pdfBytes, 'attempt2.pdf')
      .expect(200);
    const sub2Url = sub2Res.body.assignment.submittedAttachment.downloadUrl as string;
    const dbSubCount = await prisma.assignmentSubmission.count({ where: { assignmentId: asgId } });
    expect(dbSubCount).toBe(1);
    const reviewRes = await request(app)
      .get('/api/v1/assignments/pending-reviews')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(200);
    expect(reviewRes.body.pendingReviews).toEqual([
      expect.objectContaining({
        assignmentId: asgId,
        classId: cls.id,
        classCode: 'A1',
        title: 'Consensus Lab',
        pendingCount: 1,
        totalCount: 2,
      }),
    ]);

    // 5. Student 2 cannot download Student 1's submission; Faculty 1 can
    await request(app).get(sub2Url).set('Authorization', `Bearer ${stu2Tok}`).expect(403);
    await request(app).get(sub2Url).set('Authorization', `Bearer ${fac1Tok}`).expect(200);

    // 6. Private thread: Student 1 comments; Student 2 cannot see Student 1's thread; Faculty 1 replies
    await request(app)
      .post(`/api/v1/assignments/${asgId}/comments`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .send({ body: 'Private question from Student 1' })
      .expect(201);

    const stu2Comments = await request(app)
      .get(`/api/v1/assignments/${asgId}/comments`)
      .set('Authorization', `Bearer ${stu2Tok}`)
      .expect(200);
    expect(stu2Comments.body.comments).toHaveLength(0);

    const stu1SubList = await request(app)
      .get(`/api/v1/assignments/${asgId}/submissions`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .expect(200);
    const stu1ProfId = (
      stu1SubList.body.submissions as Array<{ studentId: string; status: string }>
    ).find((s) => s.status === 'submitted')!.studentId;

    await request(app)
      .post(`/api/v1/assignments/${asgId}/comments`)
      .set('Authorization', `Bearer ${fac1Tok}`)
      .send({ studentId: stu1ProfId, body: 'Faculty private reply' })
      .expect(201);

    const stu1Comments = await request(app)
      .get(`/api/v1/assignments/${asgId}/comments`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    expect(stu1Comments.body.comments).toHaveLength(2);

    // 7. Past-due assignment with allowResubmission=false sets isLate=true and blocks second submit
    const lateAsg = await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .field('title', 'No-Resubmit Late Check')
      .field('description', 'Check late & single submit')
      .field('dueAtIso', new Date(Date.now() - 3600_000).toISOString())
      .field('classOrCourseCode', 'CS401')
      .field('allowResubmission', 'false')
      .expect(201);
    const lateAsgId = lateAsg.body.assignment.id as string;
    const lateSub = await request(app)
      .post(`/api/v1/assignments/${lateAsgId}/submit`)
      .set('Authorization', `Bearer ${stu2Tok}`)
      .attach('file', pdfBytes, 'late.pdf')
      .expect(200);
    expect(lateSub.body.assignment.isLate).toBe(true);
    await request(app)
      .post(`/api/v1/assignments/${lateAsgId}/submit`)
      .set('Authorization', `Bearer ${stu2Tok}`)
      .attach('file', pdfBytes, 'late2.pdf')
      .expect(403);

    // 8. Materials: Faculty 1 uploads PDF; class student lists and downloads via auth endpoint
    const matRes = await request(app)
      .post('/api/v1/materials')
      .set('Authorization', `Bearer ${fac1Tok}`)
      .attach('file', pdfBytes, 'notes.pdf')
      .field('title', 'Week 1 Notes')
      .field('classId', cls.id)
      .field('subjectTitle', 'Distributed Systems')
      .expect(201);
    const matUrl = matRes.body.material.downloadUrl as string;

    const stuMats = await request(app)
      .get('/api/v1/materials')
      .set('Authorization', `Bearer ${stu1Tok}`)
      .expect(200);
    expect(stuMats.body.materials).toHaveLength(1);
    await request(app).get(matUrl).set('Authorization', `Bearer ${stu1Tok}`).expect(200);
    expect(cls.id).toBeTruthy();
  }, 120_000);

  it('seeds B4b assignments, comments, and materials idempotently via seedDevSampleData', async () => {
    cleanupDeptCodes.push('CS-DEMO');
    cleanupEmails.push(...DEMO_CLEANUP_EMAILS);
    await seedDevSampleData(prisma, 'DemoPass123!', uploadTmpDir);
    await seedDevSampleData(prisma, 'DemoPass123!', uploadTmpDir);

    const app = createApp({ env: { ...buildB3TestEnv(testDbUrl), uploadDir: uploadTmpDir } });
    const stuTok = await loginToken(app, 'student1.demo@campus.edu', '14052004');
    const asgRes = await request(app)
      .get('/api/v1/assignments')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(200);
    expect(asgRes.body.assignments.length).toBeGreaterThanOrEqual(2);

    const matRes = await request(app)
      .get('/api/v1/materials')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(200);
    expect(matRes.body.materials.length).toBeGreaterThanOrEqual(1);
    const dlUrl = matRes.body.materials[0].downloadUrl as string;
    await request(app).get(dlUrl).set('Authorization', `Bearer ${stuTok}`).expect(200);
  }, 120_000);
});
