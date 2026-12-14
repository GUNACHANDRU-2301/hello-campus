import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import type { Express } from 'express';
import request from 'supertest';

import { assertSafeTestDatabaseUrl } from '../../src/config/dbGuard';
import type { AppEnv } from '../../src/config/env';
import { disconnectPrisma } from '../../src/lib/prisma';

export function loadSafeTestUrl(): string {
  const cwd = process.cwd();
  const devPath = path.join(cwd, '.env');
  const testPath = path.join(cwd, '.env.test');
  const devParsed = fs.existsSync(devPath) ? dotenv.parse(fs.readFileSync(devPath)) : {};
  if (fs.existsSync(testPath)) dotenv.config({ path: testPath, override: true });
  return assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL,
    process.env.DATABASE_URL ?? devParsed.DATABASE_URL
  );
}

export function buildB3TestEnv(testDbUrl: string): AppEnv {
  return {
    nodeEnv: 'test',
    port: 4003,
    logLevel: 'silent',
    databaseUrl: testDbUrl,
    corsOrigins: ['http://localhost:8081'],
    jwtAccessSecret: 'b3-db-access-secret-minimum-32-characters-long',
    jwtRefreshSecret: 'b3-db-refresh-secret-minimum-32-characters-long',
    jwtAccessTtl: '15m',
    jwtRefreshTtlDays: 7,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 300,
    authRateLimitMaxRequests: 50,
    uploadDir: path.join(os.tmpdir(), 'hello-campus-db-test-uploads'),
    maxUploadBytes: 10 * 1024 * 1024,
  };
}

export const B3_SAMPLE_CONFIG = {
  dayOrderCycleLength: 6,
  periodsPerDay: 4,
  periods: [
    { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
    { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
    { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
    { periodNumber: 4, startTime: '11:50', endTime: '12:40' },
  ],
  breaks: [
    {
      afterPeriod: 3,
      label: 'Lunch',
      durationLabel: '20 min',
      startTime: '11:30',
      endTime: '11:50',
    },
  ],
};

export async function loginToken(
  app: Express,
  identifier: string,
  password: string,
  rotatedPassword = 'RotatedPass!2026'
): Promise<string> {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier, password })
    .expect(200);
  const token = res.body.accessToken as string;
  if (res.body.user?.mustRotatePassword) {
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: password, newPassword: rotatedPassword })
      .expect(200);
    const reLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier, password: rotatedPassword })
      .expect(200);
    return reLogin.body.accessToken as string;
  }
  return token;
}

export async function createDept(app: Express, token: string, code: string, name: string) {
  const res = await request(app)
    .post('/api/v1/departments')
    .set('Authorization', `Bearer ${token}`)
    .send({ code, name })
    .expect(201);
  return res.body.department as { id: string; code: string };
}

export async function createClass(
  app: Express,
  token: string,
  departmentId: string,
  code: string,
  name: string
) {
  const res = await request(app)
    .post('/api/v1/classes')
    .set('Authorization', `Bearer ${token}`)
    .send({ departmentId, code, name, academicBatch: '2026', semester: 1 })
    .expect(201);
  return res.body.class as { id: string; code: string };
}

export async function provisionAccount(
  app: Express,
  token: string,
  payload: Record<string, unknown>
) {
  const res = await request(app)
    .post('/api/v1/users')
    .set('Authorization', `Bearer ${token}`)
    .send(payload)
    .expect(201);
  return res.body.user as { id: string; faculty?: { id: string } };
}

export async function saveDraft(
  app: Express,
  token: string,
  classId: string,
  slots: Array<Record<string, unknown>>,
  expectedStatus = 200
) {
  const res = await request(app)
    .put(`/api/v1/timetables/classes/${classId}/draft`)
    .set('Authorization', `Bearer ${token}`)
    .send({ academicTerm: '2026-EVEN', slots })
    .expect(expectedStatus);
  return res.body.draft as { id: string } | undefined;
}

export async function fetchAuditActions(app: Express, token: string, classId: string) {
  const res = await request(app)
    .get(`/api/v1/timetables/classes/${classId}/audit`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  expect(res.body.audits[0]?.actorName).toBeTruthy();
  return (res.body.audits as Array<{ action: string }>).map((a) => a.action);
}

export async function fetchClassVersions(app: Express, token: string, classId: string) {
  const res = await request(app)
    .get(`/api/v1/timetables/classes/${classId}/versions`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  return res.body.versions as Array<{ academicTerm: string; version: number; status: string }>;
}

export const DEMO_CLEANUP_EMAILS = [
  'hod.demo@campus.edu',
  'faculty1.demo@campus.edu',
  'faculty2.demo@campus.edu',
  'student1.demo@campus.edu',
  'student2.demo@campus.edu',
] as const;

export async function cleanupB3Records(
  prisma: PrismaClient,
  emails: readonly string[],
  deptCodes: readonly string[],
  uploadDir?: string
): Promise<void> {
  const resolvedUploadDir = path.resolve(uploadDir ?? './uploads');
  const userIds =
    emails.length > 0
      ? (
          await prisma.user
            .findMany({ where: { email: { in: [...emails] } }, select: { id: true } })
            .catch(() => [])
        ).map((u) => u.id)
      : [];
  const files =
    userIds.length > 0
      ? await prisma.storedFile
          .findMany({
            where: { uploadedByUserId: { in: userIds } },
            select: { id: true, storageKey: true },
          })
          .catch(() => [])
      : [];
  if (userIds.length > 0) {
    await prisma.announcement
      .deleteMany({ where: { authorUserId: { in: userIds } } })
      .catch(() => {});
  }
  if (deptCodes.length > 0) {
    const depts = await prisma.department.findMany({ where: { code: { in: [...deptCodes] } } });
    const ids = depts.map((d) => d.id);
    if (ids.length > 0) {
      const classes = await prisma.classSection.findMany({
        where: { departmentId: { in: ids } },
        select: { id: true },
      });
      const classIds = classes.map((c) => c.id);
      if (classIds.length > 0) {
        await prisma.attendanceSession
          .deleteMany({ where: { classId: { in: classIds } } })
          .catch(() => {});
        await prisma.assignmentSubmission
          .deleteMany({ where: { assignment: { classId: { in: classIds } } } })
          .catch(() => {});
        await prisma.assignment
          .deleteMany({ where: { classId: { in: classIds } } })
          .catch(() => {});
        await prisma.learningMaterial
          .deleteMany({ where: { classId: { in: classIds } } })
          .catch(() => {});
        await prisma.announcement
          .deleteMany({ where: { targetClassId: { in: classIds } } })
          .catch(() => {});
        await prisma.timetableAuditLog
          .deleteMany({ where: { classId: { in: classIds } } })
          .catch(() => {});
        await prisma.facultySubstitution
          .deleteMany({ where: { timetableSlot: { timetable: { classId: { in: classIds } } } } })
          .catch(() => {});
        await prisma.timetable
          .deleteMany({ where: { classId: { in: classIds } } })
          .catch(() => {});
        await prisma.timetableConfig
          .deleteMany({ where: { classId: { in: classIds } } })
          .catch(() => {});
      }
      await prisma.announcement
        .deleteMany({ where: { targetDepartmentId: { in: ids } } })
        .catch(() => {});
      await prisma.classSection
        .deleteMany({ where: { departmentId: { in: ids } } })
        .catch(() => {});
      await prisma.department.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    }
  }
  for (const f of files) {
    fs.rmSync(path.join(resolvedUploadDir, f.storageKey), { force: true });
  }
  if (files.length > 0) {
    await prisma.storedFile
      .deleteMany({ where: { id: { in: files.map((f) => f.id) } } })
      .catch(() => {});
  }
  if (userIds.length > 0) {
    await prisma.pushDeliveryOutbox
      .deleteMany({ where: { userId: { in: userIds } } })
      .catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
  }
  await disconnectPrisma().catch(() => {});
}
