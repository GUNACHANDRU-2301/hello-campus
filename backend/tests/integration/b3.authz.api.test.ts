import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import { makeAuthRepoStub, TEST_ENV } from '../integration/testFixtures';

function userStub(
  id: string,
  roleCode: string,
  permissions: string[],
  scopeType: string,
  scopeId: string
): UserWithPasswordRecord {
  return {
    id,
    email: `${roleCode.toLowerCase()}@campus.edu`,
    fullName: roleCode,
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions,
    assignments: [
      { roleCode, displayName: roleCode, scopeType, scopeId, isWebOnly: roleCode !== 'STUDENT' },
    ],
  };
}

describe('Phase B3 Authorization & Validation Boundaries API', () => {
  const deptA = randomUUID();
  const deptB = randomUUID();
  const clsA = randomUUID();
  const clsB = randomUUID();
  const studentId = randomUUID();
  const hodId = randomUUID();
  const collegeAdminId = randomUUID();

  const users = new Map<string, UserWithPasswordRecord>([
    [
      studentId,
      userStub(
        studentId,
        'STUDENT',
        ['auth:self', 'calendar:read', 'timetable:read_published'],
        'CLASS',
        clsA
      ),
    ],
    [
      hodId,
      userStub(
        hodId,
        'DEPARTMENT_ADMIN',
        [
          'auth:self',
          'users:read',
          'users:write',
          'departments:read',
          'classes:read',
          'calendar:read',
          'calendar:write',
          'timetable:read_published',
          'timetable:manage',
        ],
        'DEPARTMENT',
        deptA
      ),
    ],
    [
      collegeAdminId,
      userStub(
        collegeAdminId,
        'COLLEGE_ADMIN',
        [
          'auth:self',
          'roles:assign',
          'users:write',
          'departments:write',
          'classes:write',
          'timetable:read_published',
          'timetable:read_all',
        ],
        'CAMPUS',
        ''
      ),
    ],
  ]);

  const timetablesRepo = {
    findClassDepartment: (id: string) =>
      Promise.resolve(
        id === clsA
          ? { id: clsA, departmentId: deptA, code: 'A1' }
          : id === clsB
            ? { id: clsB, departmentId: deptB, code: 'B1' }
            : null
      ),
    findStudentClassId: () => Promise.resolve(clsA),
    findFacultyId: () => Promise.resolve(null),
    countExistingFaculty: () => Promise.resolve(0),
    facultyHasPublishedSlotInClass: () => Promise.resolve(false),
    getConfig: () => Promise.resolve(null),
    upsertConfig: () => Promise.reject(new Error('unused')),
    getPublishedByClass: () => Promise.resolve(null),
    getDraftByClass: () => Promise.resolve(null),
    findTimetableById: () => Promise.resolve(null),
    getPublishedForFaculty: () => Promise.resolve([]),
    findOtherPublishedFacultySlots: () => Promise.resolve([]),
    saveDraft: () => Promise.reject(new Error('unused')),
    publishTimetable: () => Promise.reject(new Error('unused')),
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
    timetablesRepo,
  });

  const stuToken = signAccessToken(
    { userId: studentId, tokenVersion: 0, roles: ['STUDENT'] },
    TEST_ENV
  );
  const hodToken = signAccessToken(
    { userId: hodId, tokenVersion: 0, roles: ['DEPARTMENT_ADMIN'] },
    TEST_ENV
  );
  const cAdminToken = signAccessToken(
    { userId: collegeAdminId, tokenVersion: 0, roles: ['COLLEGE_ADMIN'] },
    TEST_ENV
  );

  it('blocks student from admin/HOD routes and from reading another class timetable', async () => {
    await request(app)
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${stuToken}`)
      .send({ code: 'X', name: 'X' })
      .expect(403);
    await request(app)
      .get('/api/v1/classes')
      .set('Authorization', `Bearer ${stuToken}`)
      .expect(403);
    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${stuToken}`)
      .send({})
      .expect(403);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsB}`)
      .set('Authorization', `Bearer ${stuToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsA}/draft`)
      .set('Authorization', `Bearer ${stuToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsA}/versions`)
      .set('Authorization', `Bearer ${stuToken}`)
      .expect(403);
  });

  it('blocks HOD cross-department operations and role escalation, and College Admin SUPER_ADMIN escalation', async () => {
    await request(app)
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ departmentId: deptB, code: 'B1', name: 'B1', academicBatch: '2026', semester: 1 })
      .expect(403);
    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        accountType: 'COLLEGE_ADMIN',
        email: 'esc@campus.edu',
        fullName: 'Esc',
        password: 'Password123!',
      })
      .expect(403);
    await request(app)
      .put('/api/v1/calendar')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ date: '2026-12-04', dayOrder: 1, isHoliday: false })
      .expect(403);
    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${cAdminToken}`)
      .send({
        accountType: 'SUPER_ADMIN',
        email: 'esc2@campus.edu',
        fullName: 'Esc2',
        password: 'Password123!',
      })
      .expect(403);
    await request(app)
      .post('/api/v1/roles/assign')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        targetUserId: studentId,
        roleCode: 'DEPARTMENT_ADMIN',
        scopeType: 'CAMPUS',
        scopeId: '',
      })
      .expect(403);
    await request(app)
      .post('/api/v1/roles/assign')
      .set('Authorization', `Bearer ${cAdminToken}`)
      .send({ targetUserId: studentId, roleCode: 'SUPER_ADMIN', scopeType: 'CAMPUS', scopeId: '' })
      .expect(403);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsB}/versions`)
      .set('Authorization', `Bearer ${hodToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/timetables/classes/${clsA}/versions`)
      .set('Authorization', `Bearer ${hodToken}`)
      .expect(200);
  });

  it('validates TimetableConfig and Calendar payloads with Zod (400)', async () => {
    await request(app)
      .put(`/api/v1/timetables/classes/${clsA}/config`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        dayOrderCycleLength: 6,
        periodsPerDay: 2,
        periods: [{ periodNumber: 1, startTime: '09:00', endTime: '09:50' }],
        breaks: [],
      })
      .expect(400);
    await request(app)
      .put('/api/v1/calendar')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ date: '12-04-2026', departmentId: deptA, isHoliday: false, dayOrder: 1 })
      .expect(400);
  });
});
