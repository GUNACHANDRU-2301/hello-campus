import request from 'supertest';

import { createApp } from '../../src/app';
import { createIntegrationRepositories, TEST_ENV } from './inMemoryRepos';

describe('Auth Lifecycle & Refresh Token Rotation API (B2)', () => {
  it('validates login inputs with Zod and stores hashed (never raw) refresh tokens', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const invalidRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: '' })
      .expect(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);

    const refreshToken = loginRes.body.refreshToken as string;
    expect(loginRes.body.accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();

    const storedRows = [...harness.state.tokens.values()];
    expect(storedRows).toHaveLength(1);
    expect(storedRows[0]?.tokenHash).not.toBe(refreshToken);
    expect(storedRows[0]?.tokenHash).toHaveLength(64);
  });

  it('rotates refresh tokens and revokes entire family on replay detection', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const rt1 = login.body.refreshToken as string;

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt1 })
      .expect(200);
    const rt2 = rotated.body.refreshToken as string;
    expect(rt2).not.toBe(rt1);

    // Replaying rt1 triggers family-wide revocation
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 }).expect(401);
    expect(harness.state.audits.some((a) => a.action === 'REFRESH_TOKEN_REUSE_DETECTED')).toBe(
      true
    );

    // Even rt2 in the compromised family is now rejected
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt2 }).expect(401);
  });

  it('invalidates tokens cleanly on logout and password change', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const access1 = login.body.accessToken as string;
    const refresh1 = login.body.refreshToken as string;

    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${access1}`)
      .send({ currentPassword: 'CampusPass!123', newPassword: 'NewCampusPass!456' })
      .expect(200);

    // Old access & refresh tokens are invalidated after password rotation
    await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${access1}`).expect(401);
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: refresh1 }).expect(401);

    // Re-login with new password and logout
    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'student@campus.edu', password: 'NewCampusPass!456' })
      .expect(200);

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
});
