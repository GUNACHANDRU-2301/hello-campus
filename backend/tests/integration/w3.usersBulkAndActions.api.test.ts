import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { createApp } from '../../src/app';
import { ConflictError } from '../../src/errors/AppError';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { BulkUsersRepository } from '../../src/modules/users/users.bulkRepository';
import type {
  ProvisionedUserRecord,
  UsersRepository,
} from '../../src/modules/users/users.repository';
import { makeAuthRepoStub, TEST_ENV } from './testFixtures';

function makeAuthActor(id: string, roleCode: string, deptId = ''): UserWithPasswordRecord {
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
    passwordHash: 'hash',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions: SYSTEM_ROLES.find((r) => r.code === roleCode)?.permissions ?? [],
    assignments,
  };
}

function makeStu(
  id: string,
  email: string,
  roll: string,
  deptId: string,
  clsId: string,
  locked = false
): ProvisionedUserRecord {
  return {
    id,
    email,
    fullName: roll,
    isActive: true,
    mustRotatePassword: false,
    failedLoginAttempts: locked ? 5 : 0,
    lockedUntil: locked ? new Date(Date.now() + 60_000).toISOString() : null,
    roles: ['STUDENT'],
    assignments: [
      {
        roleCode: 'STUDENT',
        displayName: 'Student',
        scopeType: 'CLASS',
        scopeId: clsId,
        isWebOnly: false,
      },
    ],
    student: { id: randomUUID(), rollNumber: roll, departmentId: deptId, classId: clsId },
  };
}

describe('Step W3 CSV Bulk Import & User Actions API Integration Tests', () => {
  const [deptA, deptB, clsA, clsB] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const [hodId, caId, saId, stuAId, stuBId] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];

  const actors = new Map<string, UserWithPasswordRecord>([
    [hodId, makeAuthActor(hodId, 'DEPARTMENT_ADMIN', deptA)],
    [caId, makeAuthActor(caId, 'COLLEGE_ADMIN')],
    [saId, makeAuthActor(saId, 'SUPER_ADMIN')],
    [stuAId, makeAuthActor(stuAId, 'STUDENT')],
  ]);

  const makeAdmin = (
    id: string,
    email: string,
    fullName: string,
    roleCode: string,
    scopeId = ''
  ): ProvisionedUserRecord => ({
    id,
    email,
    fullName,
    isActive: true,
    mustRotatePassword: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    roles: [roleCode],
    assignments: [
      {
        roleCode,
        displayName: roleCode,
        scopeType: scopeId ? 'DEPARTMENT' : 'CAMPUS',
        scopeId,
        isWebOnly: true,
      },
    ],
  });

  const managed = new Map<string, ProvisionedUserRecord>([
    [stuAId, makeStu(stuAId, 'stua@campus.edu', '26CS01', deptA, clsA, true)],
    [stuBId, makeStu(stuBId, 'stub@campus.edu', '26EC01', deptB, clsB)],
    [hodId, makeAdmin(hodId, 'hod@campus.edu', 'HOD A', 'DEPARTMENT_ADMIN', deptA)],
    [saId, makeAdmin(saId, 'sa@campus.edu', 'Super Admin', 'SUPER_ADMIN')],
  ]);

  const bulkCommitCalls: number[] = [];
  const bulkRepo: BulkUsersRepository = {
    loadImportLookups: () =>
      Promise.resolve({
        roleId: randomUUID(),
        departments: [
          { id: deptA, code: 'CS' },
          { id: deptB, code: 'EC' },
        ],
        classes: [
          { id: clsA, departmentId: deptA, code: 'CS-A' },
          { id: clsB, departmentId: deptB, code: 'EC-A' },
        ],
        existingEmails: new Set(['stua@campus.edu']),
        existingCodes: new Set(['26cs01']),
      }),
    bulkCommitUsers: ({ students, faculty, accountType }) => {
      const importedCount = accountType === 'STUDENT' ? students.length : faculty.length;
      bulkCommitCalls.push(importedCount);
      return Promise.resolve({ importedCount });
    },
  };

  const usersRepo: UsersRepository = {
    list: () => Promise.resolve([...managed.values()]),
    findById: (id) => Promise.resolve(managed.get(id) ?? null),
    createUser: () => Promise.reject(new Error('unused')),
    unlockAccount: (_a, id) =>
      Promise.resolve({ ...managed.get(id)!, failedLoginAttempts: 0, lockedUntil: null }),
    resetPassword: ({ targetUserId }) =>
      Promise.resolve({ ...managed.get(targetUserId)!, mustRotatePassword: true }),
    setActiveState: ({ targetUserId, isActive }) =>
      Promise.resolve({ ...managed.get(targetUserId)!, isActive }),
    updateStudentDetails: ({ targetUserId, fullName, rollNumber }) => {
      const cur = managed.get(targetUserId)!;
      if (
        rollNumber &&
        [...managed.values()].some(
          (u) => u.id !== targetUserId && u.student?.rollNumber.toUpperCase() === rollNumber
        )
      ) {
        return Promise.reject(
          new ConflictError('An account with this register number or staff ID already exists')
        );
      }
      const next = {
        ...cur,
        ...(fullName ? { fullName } : {}),
        ...(cur.student && rollNumber ? { student: { ...cur.student, rollNumber } } : {}),
      };
      managed.set(targetUserId, next);
      return Promise.resolve(next);
    },
  };

  const unused = {} as never;
  const app = createApp({
    env: TEST_ENV,
    healthRepo: { pingDatabase: () => Promise.resolve(true) },
    authRepo: makeAuthRepoStub(actors),
    rolesRepo: unused,
    departmentsRepo: unused,
    classesRepo: unused,
    usersRepo,
    bulkUsersRepo: bulkRepo,
    calendarRepo: unused,
    timetablesRepo: unused,
  });

  const tok = (id: string, role: string) =>
    signAccessToken({ userId: id, tokenVersion: 0, roles: [role] }, TEST_ENV);
  const [hodTok, caTok, saTok, stuTok] = [
    tok(hodId, 'DEPARTMENT_ADMIN'),
    tok(caId, 'COLLEGE_ADMIN'),
    tok(saId, 'SUPER_ADMIN'),
    tok(stuAId, 'STUDENT'),
  ];
  const post = (url: string, bearer: string) =>
    request(app).post(url).set('Authorization', `Bearer ${bearer}`);

  it('serves CSV templates and enforces permission & cross-department checks', async () => {
    const tpl = await request(app)
      .get('/api/v1/users/import/template?accountType=STUDENT')
      .set('Authorization', `Bearer ${hodTok}`)
      .expect(200);
    expect(tpl.text).toContain('email,fullName,rollNumber,dateOfBirth,departmentCode,classCode');
    await request(app)
      .get('/api/v1/users/import/template?accountType=STUDENT')
      .set('Authorization', `Bearer ${stuTok}`)
      .expect(403);

    const cross =
      'email,fullName,rollNumber,dateOfBirth,departmentCode,classCode\nx@campus.edu,Cross,26EC99,14052004,EC,EC-A\n';
    await post('/api/v1/users/import/preview', hodTok)
      .field('accountType', 'STUDENT')
      .attach('file', Buffer.from(cross), 'cross.csv')
      .expect(403);
  });

  it('previews per-row errors, commits faculty CSV in one batch, and generates one-time temp passwords', async () => {
    const badCsv =
      'email,fullName,rollNumber,dateOfBirth,departmentCode,classCode\nstua@campus.edu,Dup DB,26CS99,14052004,CS,CS-A\nbad@campus.edu,Bad DOB,26CS88,31022004,CS,CS-A\ngood@campus.edu,Good Stu,26CS77,2004-06-15,CS,CS-A';
    const prev = await post('/api/v1/users/import/preview', hodTok)
      .field('accountType', 'STUDENT')
      .attach('file', Buffer.from(badCsv), 'stu.csv')
      .expect(200);
    expect(prev.body.preview).toMatchObject({ validCount: 1, errorCount: 2 });

    const facCsv =
      'email,fullName,staffId,initials,designation,departmentCodes,temporaryPassword\nf1@campus.edu,Dr. One,FAC901,DO,Prof,CS,\nf2@campus.edu,Dr. Two,FAC902,DT,Prof,CS,SuppliedPass!99';
    const commit = await post('/api/v1/users/import/commit', hodTok)
      .field('accountType', 'FACULTY')
      .attach('file', Buffer.from(facCsv), 'fac.csv')
      .expect(201);
    expect(commit.body.result.importedCount).toBe(2);
    expect(commit.body.result.generatedPasswords).toHaveLength(1);
    expect(commit.body.result.generatedPasswords[0].staffId).toBe('FAC901');
    expect(bulkCommitCalls).toEqual([2]);
  });

  it('enforces HOD scope and Super-Admin-only admin rules on unlock, reset-password, deactivate, reactivate', async () => {
    await post(`/api/v1/users/${stuAId}/unlock`, hodTok).expect(200);
    await post(`/api/v1/users/${stuBId}/deactivate`, hodTok).expect(403);
    await post(`/api/v1/users/${hodId}/reset-password`, caTok).send({}).expect(403);
    await post(`/api/v1/users/${saId}/unlock`, caTok).expect(403);
    await post(`/api/v1/users/${saId}/reset-password`, caTok).send({}).expect(403);
    await post(`/api/v1/users/${saId}/deactivate`, caTok).expect(403);
    const reset = await post(`/api/v1/users/${hodId}/reset-password`, saTok).send({}).expect(200);
    expect(reset.body.generated).toBe(true);
    expect(typeof reset.body.temporaryPassword).toBe('string');
    await post(`/api/v1/users/${stuAId}/deactivate`, hodTok).expect(200);
    await post(`/api/v1/users/${stuAId}/reactivate`, hodTok).expect(200);
  });

  it('allows scoped student name/rollNumber edits with validation, 409 conflicts, and authz isolation', async () => {
    await request(app)
      .patch(`/api/v1/users/${stuAId}`)
      .set('Authorization', `Bearer ${stuTok}`)
      .send({ fullName: 'Self Hack' })
      .expect(403);

    await request(app)
      .patch(`/api/v1/users/${stuBId}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ fullName: 'Cross Dept' })
      .expect(403);

    await request(app)
      .patch(`/api/v1/users/${stuAId}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({})
      .expect(400);

    await request(app)
      .patch(`/api/v1/users/${stuAId}`)
      .set('Authorization', `Bearer ${caTok}`)
      .send({ rollNumber: '26EC01' })
      .expect(409);

    const okRes = await request(app)
      .patch(`/api/v1/users/${stuAId}`)
      .set('Authorization', `Bearer ${hodTok}`)
      .send({ fullName: 'Student A Edited', rollNumber: ' 26cs90 ' })
      .expect(200);
    expect(okRes.body.user.id).toBe(stuAId);
    expect(okRes.body.user.fullName).toBe('Student A Edited');
    expect(okRes.body.user.student.rollNumber).toBe('26CS90');
  });
});
