import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import request from 'supertest';

import { SYSTEM_ROLES } from '../../prisma/seedCatalog';
import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import { createLocalDiskStorage } from '../../src/modules/files/localDiskStorage';
import { buildB4bAuthzTestStubs } from './b4b.authz.stubs';
import { TEST_ENV } from './testFixtures';

describe('Pre-Launch Security Hardening API Verification', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-sec-int-'));
  const storage = createLocalDiskStorage(tmpDir);
  const { ids, repos } = buildB4bAuthzTestStubs();
  const pendingUserId = randomUUID();
  const unused = {} as never;

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const extraUsers = new Map<string, UserWithPasswordRecord>([
    [
      pendingUserId,
      {
        id: pendingUserId,
        email: 'pending@campus.edu',
        fullName: 'Pending User',
        passwordHash: 'x',
        isActive: true,
        tokenVersion: 0,
        mustRotatePassword: true,
        roles: ['DEPARTMENT_ADMIN'],
        permissions: SYSTEM_ROLES.find((r) => r.code === 'DEPARTMENT_ADMIN')?.permissions ?? [],
        assignments: [],
      },
    ],
  ]);

  const baseAuth = repos.authRepo;
  const authRepo = {
    ...baseAuth,
    findUserById: async (uid: string) => extraUsers.get(uid) ?? (await baseAuth.findUserById(uid)),
  };

  const app = createApp({
    env: {
      ...TEST_ENV,
      uploadDir: tmpDir,
      corsOrigins: ['https://admin.campus.example'],
      authRateLimitMaxRequests: 2,
      rateLimitMaxRequests: 200,
    },
    healthRepo: { pingDatabase: () => Promise.resolve(true) },
    authRepo,
    rolesRepo: unused,
    departmentsRepo: unused,
    classesRepo: unused,
    usersRepo: unused,
    calendarRepo: unused,
    timetablesRepo: unused,
    attendanceRepo: unused,
    filesRepo: repos.filesRepo,
    assignmentsRepo: repos.assignmentsRepo,
    announcementsRepo: unused,
    materialsRepo: repos.materialsRepo,
    notificationsRepo: unused,
    storageProvider: storage,
  });

  const tok = (uid: string, roles: string[]) =>
    signAccessToken({ userId: uid, roles, tokenVersion: 0 }, TEST_ENV);

  it('rejects unauthenticated requests (401) across all protected routers', async () => {
    const uid = randomUUID();
    const cases: Array<readonly ['get' | 'post' | 'put' | 'patch' | 'delete', string]> = [
      ['post', '/api/v1/auth/logout'],
      ['post', '/api/v1/auth/change-password'],
      ['get', '/api/v1/auth/me'],
      ['get', '/api/v1/roles'],
      ['post', '/api/v1/roles'],
      ['post', '/api/v1/roles/assign'],
      ['get', '/api/v1/departments'],
      ['post', '/api/v1/departments'],
      ['delete', `/api/v1/departments/${uid}`],
      ['get', '/api/v1/classes'],
      ['post', '/api/v1/classes'],
      ['delete', `/api/v1/classes/${uid}`],
      ['get', '/api/v1/users'],
      ['post', '/api/v1/users'],
      ['get', '/api/v1/users/import/template'],
      ['post', '/api/v1/users/import/preview'],
      ['post', '/api/v1/users/import/commit'],
      ['post', `/api/v1/users/${uid}/unlock`],
      ['post', `/api/v1/users/${uid}/reset-password`],
      ['post', `/api/v1/users/${uid}/deactivate`],
      ['post', `/api/v1/users/${uid}/reactivate`],
      ['get', '/api/v1/calendar/today'],
      ['put', '/api/v1/calendar'],
      ['get', '/api/v1/timetables/me'],
      ['put', `/api/v1/timetables/classes/${uid}/config`],
      ['get', '/api/v1/attendance/me/summary'],
      ['get', `/api/v1/files/${uid}/download`],
      ['get', '/api/v1/assignments'],
      ['get', '/api/v1/materials'],
      ['get', '/api/v1/announcements'],
      ['get', '/api/v1/notifications'],
    ];

    for (const [method, url] of cases) {
      await request(app)[method](url).expect(401);
    }
  });

  it('blocks every non-auth-rotation route with 403 PASSWORD_CHANGE_REQUIRED while permitting me and logout', async () => {
    const pendingTok = tok(pendingUserId, ['DEPARTMENT_ADMIN']);
    const blockedUrls: Array<readonly ['get' | 'post', string]> = [
      ['get', '/api/v1/departments'],
      ['get', '/api/v1/classes'],
      ['get', '/api/v1/users'],
      ['get', '/api/v1/roles'],
      ['get', '/api/v1/calendar/today'],
      ['get', '/api/v1/timetables/me'],
      ['get', '/api/v1/assignments'],
      ['get', '/api/v1/materials'],
      ['get', '/api/v1/announcements'],
      ['get', '/api/v1/notifications'],
      ['get', `/api/v1/files/${ids.subFileId}/download`],
    ];

    for (const [method, url] of blockedUrls) {
      const res = await request(app)
        [method](url)
        .set('Authorization', `Bearer ${pendingTok}`)
        .expect(403);
      expect(res.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    }

    await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${pendingTok}`)
      .expect(200);
    await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${pendingTok}`)
      .send({})
      .expect(200);
  });

  it('blocks cross-student comment posting/reading and cross-faculty assignment access', async () => {
    const stu1Tok = tok(ids.stu1User, ['STUDENT']);
    const fac2Tok = tok(ids.fac2User, ['FACULTY']);

    await request(app)
      .post(`/api/v1/assignments/${ids.asgA}/comments`)
      .set('Authorization', `Bearer ${stu1Tok}`)
      .send({ body: 'Attempt cross-thread write', studentId: randomUUID() })
      .expect(403);

    await request(app)
      .post(`/api/v1/assignments/${ids.asgA}/comments`)
      .set('Authorization', `Bearer ${fac2Tok}`)
      .send({ body: 'Foreign faculty comment', studentId: randomUUID() })
      .expect(403);

    await request(app)
      .get(`/api/v1/files/${ids.matFileId}/download`)
      .set('Authorization', `Bearer ${fac2Tok}`)
      .expect(403);

    await request(app)
      .get(`/api/v1/files/${ids.briefFileId}/download`)
      .set('Authorization', `Bearer ${fac2Tok}`)
      .expect(403);
  });

  it('enforces helmet headers, strict CORS allowlist, /health exemption, and auth brute-force rate limit', async () => {
    const h = await request(app).get('/health').expect(200);
    expect(h.headers['x-content-type-options']).toBe('nosniff');
    expect(h.headers['x-frame-options']).toBe('SAMEORIGIN');

    const okCors = await request(app)
      .get('/health')
      .set('Origin', 'https://admin.campus.example')
      .expect(200);
    expect(okCors.headers['access-control-allow-origin']).toBe('https://admin.campus.example');

    await request(app).get('/health').set('Origin', 'https://evil.example.com').expect(403);

    await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'none@x.edu', password: 'x' })
      .expect(401);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'none@x.edu', password: 'x' })
      .expect(401);
    const limited = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'none@x.edu', password: 'x' })
      .expect(429);
    expect(limited.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
