import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { createApp } from '../../src/app';
import {
  B3_SAMPLE_CONFIG,
  buildB3TestEnv,
  cleanupB3Records,
  createClass,
  createDept,
  loadSafeTestUrl,
  loginToken,
  provisionAccount,
} from './b3.db.helpers';

describe('Safe Delete Real Neon DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const uploadTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-safedel-db-'));
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];
  const cleanupAuditTargetIds: string[] = [];

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    fs.rmSync(uploadTmpDir, { recursive: true, force: true });
    if (!prisma) return;
    if (cleanupAuditTargetIds.length > 0) {
      await prisma.authAuditLog
        .deleteMany({ where: { targetId: { in: cleanupAuditTargetIds } } })
        .catch(() => {});
    }
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes, uploadTmpDir);
    await prisma.$disconnect();
  }, 30_000);

  it('deletes empty records with audit logs, blocks HOD with 403, and blocks referenced records with 409', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const [saEmail, caEmail, hodEmail, facEmail, stuEmail] = [
      `sd-sa-${tag}@campus.edu`,
      `sd-ca-${tag}@campus.edu`,
      `sd-hod-${tag}@campus.edu`,
      `sd-fac-${tag}@campus.edu`,
      `sd-stu-${tag}@campus.edu`,
    ];
    cleanupEmails.push(saEmail, caEmail, hodEmail, facEmail, stuEmail);

    await seedRbacAndSuperAdmin(prisma, {
      email: saEmail,
      password: 'SafeDelSuper!Password123',
      fullName: 'SafeDel SA',
    });
    const app = createApp({ env: { ...buildB3TestEnv(testDbUrl), uploadDir: uploadTmpDir } });
    const saTok = await loginToken(app, saEmail, 'SafeDelSuper!Password123');

    const emptyDeptCode = `SDE-${tag}`;
    const busyDeptCode = `SDB-${tag}`;
    cleanupDeptCodes.push(emptyDeptCode, busyDeptCode);
    const [emptyDept, busyDept] = await Promise.all([
      createDept(app, saTok, emptyDeptCode, 'Empty Delete Dept'),
      createDept(app, saTok, busyDeptCode, 'Busy Delete Dept'),
    ]);
    cleanupAuditTargetIds.push(emptyDept.id, busyDept.id);

    const [emptyCls, busyCls] = await Promise.all([
      createClass(app, saTok, busyDept.id, `SDCE-${tag}`, 'Empty Class'),
      createClass(app, saTok, busyDept.id, `SDCB-${tag}`, 'Busy Class'),
    ]);
    cleanupAuditTargetIds.push(emptyCls.id, busyCls.id);

    const [caUser, hodUser, facUser, stuUser] = await Promise.all([
      provisionAccount(app, saTok, {
        accountType: 'COLLEGE_ADMIN',
        email: caEmail,
        fullName: 'SafeDel CA',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'DEPARTMENT_ADMIN',
        departmentId: busyDept.id,
        email: hodEmail,
        fullName: 'SafeDel HOD',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'FACULTY',
        departmentIds: [busyDept.id],
        staffId: `SDS-${tag}`,
        initials: 'SF',
        email: facEmail,
        fullName: 'SafeDel Faculty',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: busyDept.id,
        classId: busyCls.id,
        rollNumber: `SDR-${tag}`,
        dateOfBirth: '2004-05-14',
        email: stuEmail,
        fullName: 'SafeDel Student',
      }),
    ]);

    const [caTok, hodTok] = await Promise.all([
      loginToken(app, caEmail, 'Password123!'),
      loginToken(app, hodEmail, 'Password123!'),
    ]);

    await request(app)
      .delete(`/api/v1/classes/${emptyCls.id}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(403);
    await request(app)
      .delete(`/api/v1/departments/${emptyDept.id}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(403);

    const delClsRes = await request(app)
      .delete(`/api/v1/classes/${emptyCls.id}`)
      .set('Authorization', `Bearer ${caTok}`)
      .expect(200);
    expect(delClsRes.body.deletedId).toBe(emptyCls.id);
    expect(await prisma.classSection.findUnique({ where: { id: emptyCls.id } })).toBeNull();
    const clsAudit = await prisma.authAuditLog.findFirst({
      where: { action: 'CLASS_DELETED', targetId: emptyCls.id },
    });
    expect(clsAudit?.actorUserId).toBe(caUser.id);
    expect(clsAudit?.targetType).toBe('ClassSection');

    const delDeptRes = await request(app)
      .delete(`/api/v1/departments/${emptyDept.id}`)
      .set('Authorization', `Bearer ${saTok}`)
      .expect(200);
    expect(delDeptRes.body.deletedId).toBe(emptyDept.id);
    expect(await prisma.department.findUnique({ where: { id: emptyDept.id } })).toBeNull();
    const deptAudit = await prisma.authAuditLog.findFirst({
      where: { action: 'DEPARTMENT_DELETED', targetId: emptyDept.id },
    });
    expect(deptAudit?.targetType).toBe('Department');

    await request(app)
      .put(`/api/v1/timetables/classes/${busyCls.id}/config`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(B3_SAMPLE_CONFIG)
      .expect(200);
    const draftRes = await request(app)
      .put(`/api/v1/timetables/classes/${busyCls.id}/draft`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({
        academicTerm: '2026-2027 ODD',
        slots: [
          {
            dayOrder: 1,
            periodNumber: 1,
            periodSpan: 1,
            slotType: 'THEORY',
            courseTitle: 'Distributed Systems',
            room: 'CS-101',
            facultyIds: [facUser.faculty!.id],
          },
        ],
      })
      .expect(200);
    const ttId = draftRes.body.draft.id as string;
    const slotId = draftRes.body.draft.slots[0].id as string;

    const stored = await prisma.storedFile.create({
      data: {
        storageProvider: 'local',
        storageKey: `sd-test-${tag}.pdf`,
        originalName: 'notes.pdf',
        detectedMimeType: 'application/pdf',
        extension: 'pdf',
        sizeBytes: 128,
        sha256: 'a'.repeat(64),
        uploadedByUserId: facUser.id,
      },
    });
    const sessionDate = new Date('2026-10-12T00:00:00.000Z');
    await Promise.all([
      prisma.attendanceSession.create({
        data: {
          timetableSlotId: slotId,
          classId: busyCls.id,
          facultyId: facUser.faculty!.id,
          sessionDate,
          dayOrder: 1,
          periodNumber: 1,
          courseCode: '',
          courseTitle: 'Distributed Systems',
          editableUntil: new Date('2026-10-13T00:00:00.000Z'),
        },
      }),
      prisma.assignment.create({
        data: {
          classId: busyCls.id,
          facultyId: facUser.faculty!.id,
          courseCode: '',
          courseTitle: 'Distributed Systems',
          title: 'Lab 1',
          description: 'Complete lab 1',
          dueAt: new Date('2026-10-20T00:00:00.000Z'),
        },
      }),
      prisma.learningMaterial.create({
        data: {
          classId: busyCls.id,
          facultyId: facUser.faculty!.id,
          courseCode: '',
          courseTitle: 'Distributed Systems',
          title: 'Week 1 Notes',
          fileType: 'PDF',
          fileId: stored.id,
        },
      }),
      prisma.announcement.create({
        data: {
          title: 'Class Notice',
          body: 'Class exam notice',
          audience: 'CLASS',
          targetClassId: busyCls.id,
          authorUserId: hodUser.id,
        },
      }),
      prisma.notification.create({
        data: {
          userId: stuUser.id,
          title: 'Timetable Published',
          body: 'Check schedule',
          targetKind: 'TIMETABLE',
          targetId: ttId,
        },
      }),
      prisma.academicCalendarDay.create({
        data: {
          calendarDate: sessionDate,
          scopeKey: `DEPT:${busyDept.id}`,
          departmentId: busyDept.id,
          dayOrder: 1,
        },
      }),
    ]);

    const busyClsRes = await request(app)
      .delete(`/api/v1/classes/${busyCls.id}`)
      .set('Authorization', `Bearer ${caTok}`)
      .expect(409);
    for (const msgPart of [
      '1 student',
      '1 timetable',
      '1 slot',
      '1 faculty link',
      '1 attendance session',
      '1 assignment',
      '1 material',
      '1 announcement',
      '1 notification',
      'Deactivate it instead.',
    ]) {
      expect(busyClsRes.body.error.message).toContain(msgPart);
    }

    const busyDeptRes = await request(app)
      .delete(`/api/v1/departments/${busyDept.id}`)
      .set('Authorization', `Bearer ${saTok}`)
      .expect(409);
    for (const msgPart of [
      '1 class',
      '1 student',
      '1 faculty link',
      '1 timetable',
      '1 notification',
      '1 calendar entry',
      'Deactivate it instead.',
    ]) {
      expect(busyDeptRes.body.error.message).toContain(msgPart);
    }

    expect(await prisma.classSection.findUnique({ where: { id: busyCls.id } })).not.toBeNull();
    expect(await prisma.department.findUnique({ where: { id: busyDept.id } })).not.toBeNull();

    // Dependencies summary endpoint reflects granular blockers
    const busyDeps = await request(app)
      .get(`/api/v1/classes/${busyCls.id}/dependencies`)
      .set('Authorization', `Bearer ${caTok}`)
      .expect(200);
    expect(busyDeps.body.dependencies.canDelete).toBe(false);
    expect(busyDeps.body.dependencies.breakdown.students).toBe(1);
    expect(busyDeps.body.dependencies.breakdown.assignments).toBe(1);

    // Edit active and inactive class codes while preserving immutable ID & rejecting duplicates
    const inactiveCls = await createClass(app, saTok, busyDept.id, `SDCI-${tag}`, 'Inactive Class');
    cleanupAuditTargetIds.push(inactiveCls.id);
    await request(app)
      .patch(`/api/v1/classes/${inactiveCls.id}`)
      .set('Authorization', `Bearer ${caTok}`)
      .send({ isActive: false })
      .expect(200);

    await request(app)
      .patch(`/api/v1/classes/${inactiveCls.id}`)
      .set('Authorization', `Bearer ${caTok}`)
      .send({ code: `SDCB-${tag}` })
      .expect(409);

    const editedInactive = await request(app)
      .patch(`/api/v1/classes/${inactiveCls.id}`)
      .set('Authorization', `Bearer ${caTok}`)
      .send({ code: `sdci2-${tag}` })
      .expect(200);
    expect(editedInactive.body.class.id).toBe(inactiveCls.id);
    expect(editedInactive.body.class.code).toBe(`SDCI2-${tag}`);
    expect(editedInactive.body.class.isActive).toBe(false);

    const editedBusy = await request(app)
      .patch(`/api/v1/classes/${busyCls.id}`)
      .set('Authorization', `Bearer ${caTok}`)
      .send({ code: `sdcb2-${tag}` })
      .expect(200);
    expect(editedBusy.body.class.id).toBe(busyCls.id);
    expect(editedBusy.body.class.code).toBe(`SDCB2-${tag}`);
    const codeAudit = await prisma.authAuditLog.findFirst({
      where: { action: 'CLASS_CODE_UPDATED', targetId: busyCls.id },
    });
    expect(codeAudit?.actorUserId).toBe(caUser.id);

    // Block deletion when indirect target dependencies exist (announcement target + event target)
    const targetOnlyCls = await createClass(app, saTok, busyDept.id, `SDCT-${tag}`, 'Target Only');
    cleanupAuditTargetIds.push(targetOnlyCls.id);
    const targetedNotice = await prisma.announcement.create({
      data: {
        title: 'Multi-Class Notice',
        body: 'Targeted notice',
        audience: 'CLASS',
        authorUserId: hodUser.id,
        targetClasses: { create: [{ classId: targetOnlyCls.id }] },
      },
    });
    await request(app)
      .delete(`/api/v1/classes/${targetOnlyCls.id}`)
      .set('Authorization', `Bearer ${caTok}`)
      .expect(409);
    await prisma.announcement.delete({ where: { id: targetedNotice.id } });

    // Concurrent enrollment vs class delete race never orphans a student or fails with 500
    const raceCls = await createClass(app, saTok, busyDept.id, `SDCR-${tag}`, 'Race Class');
    cleanupAuditTargetIds.push(raceCls.id);
    const raceEmail = `sd-race-${tag}@campus.edu`;
    cleanupEmails.push(raceEmail);
    const [delRaceRes, enrollRaceRes] = await Promise.all([
      request(app).delete(`/api/v1/classes/${raceCls.id}`).set('Authorization', `Bearer ${caTok}`),
      request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${saTok}`)
        .send({
          accountType: 'STUDENT',
          departmentId: busyDept.id,
          classId: raceCls.id,
          rollNumber: `SDRR-${tag}`,
          dateOfBirth: '2004-06-15',
          email: raceEmail,
          fullName: 'Race Student',
        }),
    ]);
    if (delRaceRes.status === 200) {
      expect(enrollRaceRes.status).toBe(404);
      expect(await prisma.classSection.findUnique({ where: { id: raceCls.id } })).toBeNull();
    } else {
      expect(delRaceRes.status).toBe(409);
      expect(enrollRaceRes.status).toBe(201);
      expect(await prisma.classSection.findUnique({ where: { id: raceCls.id } })).not.toBeNull();
    }
  }, 60_000);
});
