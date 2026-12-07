import request from 'supertest';

import { createApp } from '../../src/app';
import { MAX_FAILED_LOGIN_ATTEMPTS } from '../../src/modules/auth/auth.policy';
import { createIntegrationRepositories, TEST_ENV } from './inMemoryRepos';

describe('Auth Lifecycle, Identifier Login, Forced Rotation & Lockout API', () => {
  it('validates login inputs with Zod, resolves email vs code case-insensitively, and stores hashed tokens', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const invalidRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'not-an-email@', password: '' })
      .expect(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    // Login using trimmed lowercase register number instead of email
    const idLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '  26stu001 ', password: 'CampusPass!123' })
      .expect(200);
    expect(idLoginRes.body.user.email).toBe('student@campus.edu');
    expect(idLoginRes.body.accessToken).toBeTruthy();

    // Generic message on unknown identifier and wrong password (never leaks email vs ID existence)
    const unknownRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'MISSING99', password: 'CampusPass!123' })
      .expect(401);
    const wrongPwRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'student@campus.edu', password: 'WrongPassword1!' })
      .expect(401);
    expect(unknownRes.body.error.message).toBe('Invalid credentials');
    expect(wrongPwRes.body.error.message).toBe('Invalid credentials');

    const storedRows = [...harness.state.tokens.values()];
    expect(storedRows).toHaveLength(1);
    expect(storedRows[0]?.tokenHash).not.toBe(idLoginRes.body.refreshToken);
    expect(storedRows[0]?.tokenHash).toHaveLength(64);
  });

  it('rotates refresh tokens and revokes entire family on replay detection', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const rt1 = login.body.refreshToken as string;

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt1 })
      .expect(200);
    const rt2 = rotated.body.refreshToken as string;
    expect(rt2).not.toBe(rt1);

    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 }).expect(401);
    expect(harness.state.audits.some((a) => a.action === 'REFRESH_TOKEN_REUSE_DETECTED')).toBe(
      true
    );
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt2 }).expect(401);
  });

  it('enforces 403 PASSWORD_CHANGE_REQUIRED everywhere except /me, /change-password, and /logout', async () => {
    const harness = await createIntegrationRepositories();
    const stu = harness.state.users.get(harness.ids.studentId)!;
    harness.state.users.set(stu.id, { ...stu, mustRotatePassword: true });
    const app = createApp({ env: TEST_ENV, ...harness });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '26STU001', password: 'CampusPass!123' })
      .expect(200);
    expect(login.body.user.mustRotatePassword).toBe(true);
    const access1 = login.body.accessToken as string;
    const refresh1 = login.body.refreshToken as string;

    // Allowed endpoints while pending
    const mePending = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${access1}`)
      .expect(200);
    expect(mePending.body.user.mustRotatePassword).toBe(true);

    // Blocked domain endpoint
    const blockedRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${access1}`)
      .expect(403);
    expect(blockedRes.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // DOB pattern rejected when rotating password
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${access1}`)
      .send({ currentPassword: 'CampusPass!123', newPassword: '14052004' })
      .expect(400);

    // Real rotation clears flag and revokes old access + refresh tokens
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${access1}`)
      .send({ currentPassword: 'CampusPass!123', newPassword: 'NewCampusPass!456' })
      .expect(200);

    await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${access1}`).expect(401);
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: refresh1 }).expect(401);

    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '26STU001', password: 'NewCampusPass!456' })
      .expect(200);
    expect(login2.body.user.mustRotatePassword).toBe(false);

    await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${login2.body.accessToken as string}`)
      .send({ refreshToken: login2.body.refreshToken })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login2.body.refreshToken })
      .expect(401);
  });

  it('locks account after repeated failed logins even if right password is sent afterwards', async () => {
    const harness = await createIntegrationRepositories();
    const tightEnv = { ...TEST_ENV, authRateLimitMaxRequests: 50 };
    const app = createApp({ env: tightEnv, ...harness });

    for (let i = 0; i < MAX_FAILED_LOGIN_ATTEMPTS; i++) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'fac-hod-01', password: 'WrongPassword1!' })
        .expect(401);
    }

    const lockedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'fac-hod-01', password: 'CampusPass!123' })
      .expect(429);
    expect(lockedRes.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
