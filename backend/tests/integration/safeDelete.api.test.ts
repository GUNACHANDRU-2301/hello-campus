import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { createApp } from '../../src/app';
import { ConflictError } from '../../src/errors/AppError';
import { throwIfReferenced } from '../../src/lib/safeDeleteGuard';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { ClassSectionRecord } from '../../src/modules/classes/classes.repository';
import type { DepartmentRecord } from '../../src/modules/departments/departments.repository';
import { makeAuthRepoStub, TEST_ENV } from './testFixtures';

function buildActor(id: string, roleCode: string, deptId = ''): UserWithPasswordRecord {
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
    assignments: deptId
      ? [
          {
            roleCode,
            displayName: roleCode,
            scopeType: 'DEPARTMENT',
            scopeId: deptId,
            isWebOnly: true,
          },
        ]
      : [],
  };
}

describe('Safe Delete API Authorization & Conflict Messages', () => {
  const deptEmptyId = randomUUID();
  const deptBusyId = randomUUID();
  const clsEmptyId = randomUUID();
  const clsBusyId = randomUUID();
  const [saId, caId, hodId, facId, stuId] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ] as const;

  const depts: DepartmentRecord[] = [
    { id: deptEmptyId, code: 'BIO', name: 'Biotechnology', isActive: true },
    { id: deptBusyId, code: 'CS', name: 'Computer Science', isActive: true },
  ];
  const classes: ClassSectionRecord[] = [
    {
      id: clsEmptyId,
      departmentId: deptBusyId,
      departmentCode: 'CS',
      code: 'CS-EMPTY',
      name: 'CS Empty',
      academicBatch: '2026',
      semester: 1,
      isActive: true,
    },
    {
      id: clsBusyId,
      departmentId: deptBusyId,
      departmentCode: 'CS',
      code: 'CS-A',
      name: 'CS Section A',
      academicBatch: '2026',
      semester: 1,
      isActive: true,
    },
  ];

  const users = new Map<string, UserWithPasswordRecord>([
    [saId, buildActor(saId, 'SUPER_ADMIN')],
    [caId, buildActor(caId, 'COLLEGE_ADMIN')],
    [hodId, buildActor(hodId, 'DEPARTMENT_ADMIN', deptBusyId)],
    [facId, buildActor(facId, 'FACULTY')],
    [stuId, buildActor(stuId, 'STUDENT')],
  ]);
  const unused = {} as never;
  const app = createApp({
    env: TEST_ENV,
    healthRepo: { pingDatabase: () => Promise.resolve(true) },
    authRepo: makeAuthRepoStub(users),
    rolesRepo: unused,
    departmentsRepo: {
      list: () => Promise.resolve(depts),
      findById: (id) => Promise.resolve(depts.find((d) => d.id === id) ?? null),
      create: unused,
      update: unused,
      remove: ({ id }) => {
        const dept = depts.find((d) => d.id === id);
        if (!dept) throw new Error('missing');
        if (id === deptBusyId) {
          throwIfReferenced('department', dept.code, dept.name, [
            { label: 'class', pluralLabel: 'classes', count: 2 },
            { label: 'faculty link', count: 1 },
          ]);
        }
        return Promise.resolve({ deletedId: dept.id, code: dept.code, name: dept.name });
      },
    },
    classesRepo: {
      list: () => Promise.resolve(classes),
      findById: (id) => Promise.resolve(classes.find((c) => c.id === id) ?? null),
      getDependencies: (id) => {
        const cls = classes.find((c) => c.id === id);
        if (!cls) return Promise.resolve(null);
        const busy = id === clsBusyId;
        return Promise.resolve({
          classId: cls.id,
          code: cls.code,
          name: cls.name,
          canDelete: !busy,
          totalDependencies: busy ? 4 : 0,
          summaryMessage: busy ? 'Referenced by 3 students, 1 timetable. Deactivate it instead.' : null,
          breakdown: {
            students: busy ? 3 : 0,
            roleAssignments: busy ? 3 : 0,
            timetableConfigs: 0,
            timetables: busy ? 1 : 0,
            slots: 0,
            facultyLinks: 0,
            substitutions: 0,
            attendanceSessions: 0,
            attendanceRecords: 0,
            assignments: 0,
            assignmentSubmissions: 0,
            materials: 0,
            announcements: 0,
            announcementTargets: 0,
            eventTargets: 0,
            notifications: 0,
            auditRecords: 0,
          },
        });
      },
      create: unused,
      update: (id, input) => {
        const cls = classes.find((c) => c.id === id)!;
        if (input.code && classes.some((c) => c.id !== id && c.departmentId === cls.departmentId && c.code === input.code)) {
          return Promise.reject(new ConflictError(`Class ${input.code} already exists in department`));
        }
        return Promise.resolve({ ...cls, ...input });
      },
      remove: ({ id }) => {
        const cls = classes.find((c) => c.id === id)!;
        if (id === clsBusyId) {
          throwIfReferenced('class', cls.code, cls.name, [
            { label: 'student', count: 3 },
            { label: 'timetable', count: 1 },
          ]);
        }
        return Promise.resolve({ deletedId: cls.id, code: cls.code, name: cls.name });
      },
    },
    usersRepo: unused,
    calendarRepo: unused,
    timetablesRepo: unused,
  });

  const tok = (id: string, role: string) =>
    signAccessToken({ userId: id, tokenVersion: 0, roles: [role] }, TEST_ENV);

  it('rejects unauthenticated, student, faculty, and HOD delete requests', async () => {
    await request(app).delete(`/api/v1/departments/${deptEmptyId}`).expect(401);
    await request(app).delete(`/api/v1/classes/${clsEmptyId}`).expect(401);

    for (const [id, role] of [
      [stuId, 'STUDENT'],
      [facId, 'FACULTY'],
      [hodId, 'DEPARTMENT_ADMIN'],
    ] as const) {
      await request(app)
        .delete(`/api/v1/departments/${deptBusyId}`)
        .set('Authorization', `Bearer ${tok(id, role)}`)
        .expect(403);
      await request(app)
        .delete(`/api/v1/classes/${clsEmptyId}`)
        .set('Authorization', `Bearer ${tok(id, role)}`)
        .expect(403);
    }
  });

  it('returns 409 naming blockers + deactivate advice for referenced records, and 200 for empty ones', async () => {
    const busyDeptRes = await request(app)
      .delete(`/api/v1/departments/${deptBusyId}`)
      .set('Authorization', `Bearer ${tok(caId, 'COLLEGE_ADMIN')}`)
      .expect(409);
    expect(busyDeptRes.body.error.message).toContain('2 classes');
    expect(busyDeptRes.body.error.message).toContain('1 faculty link');
    expect(busyDeptRes.body.error.message).toContain('Deactivate it instead.');

    const busyClsRes = await request(app)
      .delete(`/api/v1/classes/${clsBusyId}`)
      .set('Authorization', `Bearer ${tok(saId, 'SUPER_ADMIN')}`)
      .expect(409);
    expect(busyClsRes.body.error.message).toContain('3 students');
    expect(busyClsRes.body.error.message).toContain('1 timetable');
    expect(busyClsRes.body.error.message).toContain('Deactivate it instead.');

    await request(app)
      .delete(`/api/v1/classes/${randomUUID()}`)
      .set('Authorization', `Bearer ${tok(caId, 'COLLEGE_ADMIN')}`)
      .expect(404);

    await request(app)
      .delete(`/api/v1/classes/${clsEmptyId}`)
      .set('Authorization', `Bearer ${tok(caId, 'COLLEGE_ADMIN')}`)
      .expect(200)
      .expect((res) => {
        expect(res.body).toEqual({ deletedId: clsEmptyId, code: 'CS-EMPTY', name: 'CS Empty' });
      });

    await request(app)
      .delete(`/api/v1/departments/${deptEmptyId}`)
      .set('Authorization', `Bearer ${tok(saId, 'SUPER_ADMIN')}`)
      .expect(200)
      .expect((res) => {
        expect(res.body).toEqual({
          deletedId: deptEmptyId,
          code: 'BIO',
          name: 'Biotechnology',
        });
      });
  });

  it('supports class code editing with validation/409 conflicts and dependency inspection with authz', async () => {
    const depBusy = await request(app)
      .get(`/api/v1/classes/${clsBusyId}/dependencies`)
      .set('Authorization', `Bearer ${tok(hodId, 'DEPARTMENT_ADMIN')}`)
      .expect(200);
    expect(depBusy.body.dependencies.canDelete).toBe(false);
    expect(depBusy.body.dependencies.breakdown.students).toBe(3);

    const depEmpty = await request(app)
      .get(`/api/v1/classes/${clsEmptyId}/dependencies`)
      .set('Authorization', `Bearer ${tok(caId, 'COLLEGE_ADMIN')}`)
      .expect(200);
    expect(depEmpty.body.dependencies.canDelete).toBe(true);

    await request(app)
      .get(`/api/v1/classes/${clsEmptyId}/dependencies`)
      .set('Authorization', `Bearer ${tok(stuId, 'STUDENT')}`)
      .expect(403);

    await request(app)
      .patch(`/api/v1/classes/${clsEmptyId}`)
      .set('Authorization', `Bearer ${tok(hodId, 'DEPARTMENT_ADMIN')}`)
      .send({ code: 'CS-NEW' })
      .expect(403);

    await request(app)
      .patch(`/api/v1/classes/${clsEmptyId}`)
      .set('Authorization', `Bearer ${tok(caId, 'COLLEGE_ADMIN')}`)
      .send({ code: '  ' })
      .expect(400);

    await request(app)
      .patch(`/api/v1/classes/${clsEmptyId}`)
      .set('Authorization', `Bearer ${tok(caId, 'COLLEGE_ADMIN')}`)
      .send({ code: 'CS-A' })
      .expect(409);

    const updated = await request(app)
      .patch(`/api/v1/classes/${clsEmptyId}`)
      .set('Authorization', `Bearer ${tok(saId, 'SUPER_ADMIN')}`)
      .send({ code: 'cs-b2', name: 'CS Section B2' })
      .expect(200);
    expect(updated.body.class.id).toBe(clsEmptyId);
    expect(updated.body.class.code).toBe('CS-B2');
    expect(updated.body.class.name).toBe('CS Section B2');
  });
});
