import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { TimetablesRepository } from '../../src/modules/timetables/timetables.repository';
import { makeAuthRepoStub, TEST_ENV } from './testFixtures';

function buildActor(id: string, roleCode: string, deptId = ''): UserWithPasswordRecord {
  const assignments = deptId
    ? [
        {
          roleCode,
          displayName: roleCode,
          scopeType: 'DEPARTMENT',
          scopeId: deptId,
          isWebOnly: true,
        },
      ]
    : [];
  return {
    id,
    email: `${roleCode.toLowerCase()}@campus.edu`,
    fullName: roleCode,
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions: SYSTEM_ROLES.find((r) => r.code === roleCode)?.permissions ?? [],
    assignments,
  };
}

const SAMPLE_CFG = {
  dayOrderCycleLength: 6,
  periodsPerDay: 1,
  periods: [{ periodNumber: 1, startTime: '09:00', endTime: '09:50' }],
  breaks: [],
};

const VALID_DRAFT = {
  academicTerm: '2026-EVEN',
  slots: [
    {
      dayOrder: 1,
      periodNumber: 1,
      periodSpan: 1,
      slotType: 'FREE',
      courseTitle: 'Free Period',
      room: '-',
      facultyIds: [],
    },
  ],
};

describe('Step T1 Timetable Role Permissions API Tests', () => {
  const [deptA, deptB, clsA, clsB, ttA] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const [hodId, caId, saId, stuId, facId] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];

  const users = new Map<string, UserWithPasswordRecord>([
    [hodId, buildActor(hodId, 'DEPARTMENT_ADMIN', deptA)],
    [caId, buildActor(caId, 'COLLEGE_ADMIN')],
    [saId, buildActor(saId, 'SUPER_ADMIN')],
    [stuId, buildActor(stuId, 'STUDENT')],
    [facId, buildActor(facId, 'FACULTY')],
  ]);

  const draft = {
    id: ttA,
    classId: clsA,
    academicTerm: '2026-EVEN',
    version: 1,
    status: 'DRAFT' as const,
    publishedAt: null,
    slots: [],
  };

  const repo: TimetablesRepository = {
    findClassDepartment: (id) =>
      Promise.resolve(
        id === clsA
          ? { id: clsA, departmentId: deptA, code: 'A1' }
          : id === clsB
            ? { id: clsB, departmentId: deptB, code: 'B1' }
            : null
      ),
    findStudentClassId: () => Promise.resolve(clsA),
    findFacultyId: () => Promise.resolve('fac-1'),
    countExistingFaculty: () => Promise.resolve(0),
    facultyHasPublishedSlotInClass: () => Promise.resolve(false),
    getConfig: () => Promise.resolve({ id: 'cfg', classId: clsA, ...SAMPLE_CFG }),
    upsertConfig: (_c, _u, input) => Promise.resolve({ id: 'cfg', classId: clsA, ...input }),
    getPublishedByClass: () => Promise.resolve({ ...draft, status: 'PUBLISHED' }),
    getDraftByClass: () => Promise.resolve(draft),
    findTimetableById: (id) =>
      Promise.resolve(id === ttA ? { departmentId: deptA, timetable: draft } : null),
    getPublishedForFaculty: () => Promise.resolve([]),
    findOtherPublishedFacultySlots: () => Promise.resolve([]),
    saveDraft: () => Promise.resolve(draft),
    publishTimetable: () => Promise.resolve({ ...draft, status: 'PUBLISHED' }),
    listAuditLogs: () => Promise.resolve([]),
    listClassVersions: () => Promise.resolve([]),
  };

  const unused = {} as never;
  const app = createApp({
    env: TEST_ENV,
    healthRepo: { pingDatabase: () => Promise.resolve(true) },
    authRepo: makeAuthRepoStub(users),
    rolesRepo: unused,
    departmentsRepo: unused,
    classesRepo: unused,
    usersRepo: unused,
    calendarRepo: unused,
    timetablesRepo: repo,
  });

  const tok = (id: string, role: string) =>
    signAccessToken({ userId: id, tokenVersion: 0, roles: [role] }, TEST_ENV);
  const [hodTok, caTok, saTok, stuTok, facTok] = [
    tok(hodId, 'DEPARTMENT_ADMIN'),
    tok(caId, 'COLLEGE_ADMIN'),
    tok(saId, 'SUPER_ADMIN'),
    tok(stuId, 'STUDENT'),
    tok(facId, 'FACULTY'),
  ];

  it('blocks SUPER_ADMIN and COLLEGE_ADMIN timetable writes with 403 while allowing reads (200)', async () => {
    for (const adminTok of [caTok, saTok]) {
      await request(app)
        .put(`/api/v1/timetables/classes/${clsA}/config`)
        .set('Authorization', `Bearer ${adminTok}`)
        .send(SAMPLE_CFG)
        .expect(403);
      await request(app)
        .put(`/api/v1/timetables/classes/${clsA}/draft`)
        .set('Authorization', `Bearer ${adminTok}`)
        .send(VALID_DRAFT)
        .expect(403);
      await request(app)
        .post(`/api/v1/timetables/${ttA}/publish`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(403);

      await request(app)
        .get(`/api/v1/timetables/classes/${clsA}/config`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      await request(app)
        .get(`/api/v1/timetables/classes/${clsA}/draft`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      await request(app)
        .get(`/api/v1/timetables/classes/${clsA}`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      await request(app)
        .get(`/api/v1/timetables/classes/${clsA}/versions`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      await request(app)
        .get(`/api/v1/timetables/classes/${clsA}/audit`)
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
    }
  });

  it('scopes HOD writes strictly to own department and keeps student/faculty read-only behavior', async () => {
    await request(app)
      .put(`/api/v1/timetables/classes/${clsA}/config`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(SAMPLE_CFG)
      .expect(200);
    await request(app)
      .put(`/api/v1/timetables/classes/${clsA}/draft`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(VALID_DRAFT)
      .expect(200);
    await request(app)
      .post(`/api/v1/timetables/${ttA}/publish`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(200);

    await request(app)
      .put(`/api/v1/timetables/classes/${clsB}/config`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send(SAMPLE_CFG)
      .expect(403);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsB}/draft`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(403);

    await request(app)
      .get('/api/v1/timetables/me')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(200);
    await request(app)
      .get('/api/v1/timetables/me')
      .set('Authorization', `Bearer ${facTok}`)
      .expect(200);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsA}/draft`)
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(403);
    await request(app)
      .put(`/api/v1/timetables/classes/${clsA}/config`)
      .set('Authorization', `Bearer ${facTok}`)
      .send(SAMPLE_CFG)
      .expect(403);

    const badDraftRes = await request(app)
      .put(`/api/v1/timetables/classes/${clsA}/draft`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({
        academicTerm: '2026-EVEN',
        slots: [
          {
            dayOrder: 2,
            periodNumber: 7,
            periodSpan: 1,
            slotType: 'LIBRARY',
            courseTitle: 'Library Hour',
            room: 'Central Library',
            facultyIds: [],
          },
        ],
      })
      .expect(400);
    expect(badDraftRes.body.error.message).toContain('Day 2, P7');
    expect(badDraftRes.body.error.details[0].field).toBe('dayOrder:2,period:7');
  });
});
