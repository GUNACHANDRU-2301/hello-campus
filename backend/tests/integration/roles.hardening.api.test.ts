import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type {
  RolesRepository,
  TargetUserRoleContext,
} from '../../src/modules/roles/roles.repository';
import { makeAuthRepoStub, TEST_ENV } from './testFixtures';

function makeActor(
  id: string,
  roleCode: string,
  extraPerms: string[] = []
): UserWithPasswordRecord {
  const basePerms = SYSTEM_ROLES.find((r) => r.code === roleCode)?.permissions ?? [];
  return {
    id,
    email: `${roleCode.toLowerCase()}-${id.slice(0, 4)}@campus.edu`,
    fullName: roleCode,
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions: [...basePerms, ...extraPerms],
    assignments: [],
  };
}

describe('Roles Assign Target-Scope API Hardening', () => {
  const saId = randomUUID();
  const caId = randomUUID();
  const ca2Id = randomUUID();
  const hodId = randomUUID();
  const facultyId = randomUUID();
  const unused = {} as never;

  const users = new Map<string, UserWithPasswordRecord>([
    [saId, makeActor(saId, 'SUPER_ADMIN')],
    [caId, makeActor(caId, 'COLLEGE_ADMIN')],
    [ca2Id, makeActor(ca2Id, 'COLLEGE_ADMIN')],
    [hodId, makeActor(hodId, 'DEPARTMENT_ADMIN', ['roles:assign'])],
    [facultyId, makeActor(facultyId, 'FACULTY')],
  ]);

  const targetContext: Record<string, TargetUserRoleContext> = {
    [saId]: { roles: ['SUPER_ADMIN'], isWebOnlyAdmin: true },
    [caId]: { roles: ['COLLEGE_ADMIN'], isWebOnlyAdmin: true },
    [ca2Id]: { roles: ['COLLEGE_ADMIN'], isWebOnlyAdmin: true },
    [hodId]: { roles: ['DEPARTMENT_ADMIN'], isWebOnlyAdmin: true },
    [facultyId]: { roles: ['FACULTY'], isWebOnlyAdmin: false },
  };

  const rolesRepo: RolesRepository = {
    listRoles: () => Promise.resolve([]),
    getTargetUserRoles: (uid) => Promise.resolve(targetContext[uid] ?? null),
    createRole: () => Promise.reject(new Error('unused')),
    assignRoleToUser: (_actorId, input) =>
      Promise.resolve({
        roleCode: input.roleCode,
        displayName: input.roleCode,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
        isWebOnly: false,
      }),
  };

  const app = createApp({
    env: TEST_ENV,
    healthRepo: { pingDatabase: () => Promise.resolve(true) },
    authRepo: makeAuthRepoStub(users),
    rolesRepo,
    departmentsRepo: unused,
    classesRepo: unused,
    usersRepo: unused,
    calendarRepo: unused,
    timetablesRepo: unused,
    attendanceRepo: unused,
    assignmentsRepo: unused,
    materialsRepo: unused,
    filesRepo: unused,
    announcementsRepo: unused,
    notificationsRepo: unused,
  });

  const tok = (userId: string, role: string) =>
    signAccessToken({ userId, tokenVersion: 0, roles: [role] }, TEST_ENV);
  const [saTok, caTok, hodTok] = [
    tok(saId, 'SUPER_ADMIN'),
    tok(caId, 'COLLEGE_ADMIN'),
    tok(hodId, 'DEPARTMENT_ADMIN'),
  ];

  it('blocks COLLEGE_ADMIN and HOD from assigning roles to admin-role holders', async () => {
    for (const targetUserId of [saId, ca2Id, hodId]) {
      await request(app)
        .post('/api/v1/roles/assign')
        .set('Authorization', `Bearer ${caTok}`)
        .send({ targetUserId, roleCode: 'FACULTY', scopeType: 'CAMPUS', scopeId: '' })
        .expect(403);

      await request(app)
        .post('/api/v1/roles/assign')
        .set('Authorization', `Bearer ${hodTok}`)
        .send({ targetUserId, roleCode: 'FACULTY', scopeType: 'CAMPUS', scopeId: '' })
        .expect(403);
    }
  });

  it('blocks COLLEGE_ADMIN from assigning admin roles even to a non-admin user', async () => {
    for (const roleCode of ['SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPARTMENT_ADMIN']) {
      await request(app)
        .post('/api/v1/roles/assign')
        .set('Authorization', `Bearer ${caTok}`)
        .send({ targetUserId: facultyId, roleCode, scopeType: 'CAMPUS', scopeId: '' })
        .expect(403);
    }
  });

  it('allows COLLEGE_ADMIN on non-admin users and allows SUPER_ADMIN to manage admin holders', async () => {
    await request(app)
      .post('/api/v1/roles/assign')
      .set('Authorization', `Bearer ${caTok}`)
      .send({
        targetUserId: facultyId,
        roleCode: 'STUDENT',
        scopeType: 'CAMPUS',
        scopeId: '',
      })
      .expect(200);

    await request(app)
      .post('/api/v1/roles/assign')
      .set('Authorization', `Bearer ${saTok}`)
      .send({
        targetUserId: hodId,
        roleCode: 'FACULTY',
        scopeType: 'CAMPUS',
        scopeId: '',
      })
      .expect(200);
  });
});
