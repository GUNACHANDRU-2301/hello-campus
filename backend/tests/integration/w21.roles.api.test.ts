import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { createApp } from '../../src/app';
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

describe('Step W2.1 Role Boundaries API (Classes & Departments)', () => {
  const deptA = randomUUID();
  const deptB = randomUUID();
  const clsA = randomUUID();
  const clsB = randomUUID();
  const hodId = randomUUID();
  const collegeAdminId = randomUUID();
  const superAdminId = randomUUID();

  const depts: DepartmentRecord[] = [
    { id: deptA, code: 'CS', name: 'Computer Science', isActive: true },
    { id: deptB, code: 'EC', name: 'Electronics', isActive: true },
  ];
  const classes: ClassSectionRecord[] = [
    {
      id: clsA,
      departmentId: deptA,
      departmentCode: 'CS',
      code: 'CS-A',
      name: 'CS Section A',
      academicBatch: '2026-2028',
      semester: 1,
      isActive: true,
    },
    {
      id: clsB,
      departmentId: deptB,
      departmentCode: 'EC',
      code: 'EC-A',
      name: 'EC Section A',
      academicBatch: '2026-2028',
      semester: 1,
      isActive: true,
    },
  ];

  const users = new Map<string, UserWithPasswordRecord>([
    [hodId, buildActor(hodId, 'DEPARTMENT_ADMIN', deptA)],
    [collegeAdminId, buildActor(collegeAdminId, 'COLLEGE_ADMIN')],
    [superAdminId, buildActor(superAdminId, 'SUPER_ADMIN')],
  ]);

  const unused = {} as never;
  const app = createApp({
    env: TEST_ENV,
    healthRepo: { pingDatabase: () => Promise.resolve(true) },
    authRepo: makeAuthRepoStub(users),
    rolesRepo: unused,
    departmentsRepo: {
      list: (ids) => Promise.resolve(ids ? depts.filter((d) => ids.includes(d.id)) : depts),
      findById: (id) => Promise.resolve(depts.find((d) => d.id === id) ?? null),
      create: (input) =>
        Promise.resolve({ id: randomUUID(), code: input.code, name: input.name, isActive: true }),
      update: (id, input) => {
        const cur = depts.find((d) => d.id === id)!;
        return Promise.resolve({ ...cur, ...input });
      },
      remove: ({ id }) => {
        const cur = depts.find((d) => d.id === id)!;
        return Promise.resolve({ deletedId: cur.id, code: cur.code, name: cur.name });
      },
    },
    classesRepo: {
      list: (filter) =>
        Promise.resolve(
          filter?.departmentIds
            ? classes.filter((c) => filter.departmentIds!.includes(c.departmentId))
            : classes
        ),
      findById: (id) => Promise.resolve(classes.find((c) => c.id === id) ?? null),
      create: (input) =>
        Promise.resolve({
          id: randomUUID(),
          departmentId: input.departmentId,
          departmentCode: 'CS',
          code: input.code,
          name: input.name,
          academicBatch: input.academicBatch,
          semester: input.semester,
          isActive: true,
        }),
      update: (id, input) => {
        const cur = classes.find((c) => c.id === id)!;
        return Promise.resolve({ ...cur, ...input });
      },
      remove: ({ id }) => {
        const cur = classes.find((c) => c.id === id)!;
        return Promise.resolve({ deletedId: cur.id, code: cur.code, name: cur.name });
      },
    },
    usersRepo: unused,
    calendarRepo: unused,
    timetablesRepo: unused,
  });

  const hodTok = signAccessToken(
    { userId: hodId, tokenVersion: 0, roles: ['DEPARTMENT_ADMIN'] },
    TEST_ENV
  );
  const caTok = signAccessToken(
    { userId: collegeAdminId, tokenVersion: 0, roles: ['COLLEGE_ADMIN'] },
    TEST_ENV
  );
  const saTok = signAccessToken(
    { userId: superAdminId, tokenVersion: 0, roles: ['SUPER_ADMIN'] },
    TEST_ENV
  );

  it('blocks HOD from creating, updating, or deactivating classes and departments even in own dept', async () => {
    await request(app)
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ departmentId: deptA, code: 'CS-B', name: 'CS B', academicBatch: '2026', semester: 1 })
      .expect(403);
    await request(app)
      .patch(`/api/v1/classes/${clsA}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ isActive: false })
      .expect(403);
    await request(app)
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ code: 'ME', name: 'Mechanical' })
      .expect(403);
    await request(app)
      .patch(`/api/v1/departments/${deptA}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ isActive: false })
      .expect(403);
    await request(app)
      .delete(`/api/v1/classes/${clsA}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(403);
    await request(app)
      .delete(`/api/v1/departments/${deptA}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(403);
  });

  it('scopes HOD class list strictly to own department and allows College/Super Admin writes', async () => {
    const ownList = await request(app)
      .get('/api/v1/classes')
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(200);
    expect(ownList.body.classes).toHaveLength(1);
    expect(ownList.body.classes[0].id).toBe(clsA);

    await request(app)
      .get(`/api/v1/classes?departmentId=${deptB}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(403);

    await request(app)
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${caTok}`)
      .send({ departmentId: deptA, code: 'CS-B', name: 'CS B', academicBatch: '2026', semester: 1 })
      .expect(201);
    await request(app)
      .patch(`/api/v1/classes/${clsA}`)
      .set('Authorization', `Bearer ${caTok}`)
      .send({ isActive: false })
      .expect(200);
    await request(app)
      .patch(`/api/v1/departments/${deptA}`)
      .set('Authorization', `Bearer ${saTok}`)
      .send({ name: 'CSE Updated' })
      .expect(200);
    await request(app)
      .delete(`/api/v1/classes/${clsA}`)
      .set('Authorization', `Bearer ${caTok}`)
      .expect(200);
    await request(app)
      .delete(`/api/v1/departments/${deptA}`)
      .set('Authorization', `Bearer ${saTok}`)
      .expect(200);
  });
});
