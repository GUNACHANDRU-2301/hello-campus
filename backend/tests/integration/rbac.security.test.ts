import request from 'supertest';

import { createApp } from '../../src/app';
import { createIntegrationRepositories, TEST_ENV } from './inMemoryRepos';

describe('RBAC & Anti-Spoofing Security API (B2)', () => {
  it('never trusts client-sent role or userId in headers or body', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const studentLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'student@campus.edu',
        password: 'CampusPass!123',
        role: 'SUPER_ADMIN',
        userId: harness.ids.superAdminId,
      })
      .expect(200);

    expect(studentLogin.body.user.roles).toEqual(['STUDENT']);
    expect(studentLogin.body.user.id).toBe(harness.ids.studentId);

    const studentAccess = studentLogin.body.accessToken as string;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${studentAccess}`)
      .set('X-User-Role', 'SUPER_ADMIN')
      .set('X-User-Id', harness.ids.superAdminId)
      .expect(200);
    expect(meRes.body.user.roles).toEqual(['STUDENT']);
    expect(meRes.body.user.id).toBe(harness.ids.studentId);

    await request(app)
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${studentAccess}`)
      .set('X-User-Role', 'SUPER_ADMIN')
      .expect(403);

    await request(app)
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${studentAccess}`)
      .send({ code: 'WARDEN', displayName: 'Warden', permissionCodes: ['auth:self'] })
      .expect(403);
  });

  it('enforces granular permissions across HOD and Super Admin for extensible roles', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    await request(app).get('/api/v1/roles').expect(401);

    const hodLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'hod@campus.edu', password: 'CampusPass!123' })
      .expect(200);

    await request(app)
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${hodLogin.body.accessToken as string}`)
      .expect(200);

    await request(app)
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${hodLogin.body.accessToken as string}`)
      .send({ code: 'WARDEN', displayName: 'Warden', permissionCodes: ['auth:self'] })
      .expect(403);

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'superadmin@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const adminAccess = adminLogin.body.accessToken as string;

    const createdRole = await request(app)
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${adminAccess}`)
      .send({
        code: 'WARDEN',
        displayName: 'Hostel Warden',
        isWebOnly: true,
        permissionCodes: ['auth:self'],
      })
      .expect(201);
    expect(createdRole.body.role.code).toBe('WARDEN');

    const assignRes = await request(app)
      .post('/api/v1/roles/assign')
      .set('Authorization', `Bearer ${adminAccess}`)
      .send({
        targetUserId: harness.ids.studentId,
        roleCode: 'WARDEN',
        scopeType: 'HOSTEL',
        scopeId: 'BLOCK-A',
        assignedByUserId: 'spoofed-actor-id',
      })
      .expect(200);
    expect(assignRes.body.assignment.roleCode).toBe('WARDEN');
    expect(harness.state.audits.some((a) => a.actorUserId === harness.ids.superAdminId)).toBe(true);
  });
});
