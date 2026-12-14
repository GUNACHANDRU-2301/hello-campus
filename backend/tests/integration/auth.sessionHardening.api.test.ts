import request from 'supertest';

import { createApp } from '../../src/app';
import { createIntegrationRepositories, TEST_ENV } from './inMemoryRepos';

describe('Auth Refresh Hardening, Rate Limits & Proxy Isolation (API)', () => {
  it('serializes concurrent refresh requests so only one succeeds and triggers reuse revocation', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const rt1 = login.body.refreshToken as string;

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 }),
      request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);

    const winner = r1.status === 200 ? r1 : r2;
    const loser = r1.status === 401 ? r1 : r2;
    expect(loser.body.error.code).toBe('UNAUTHORIZED');
    expect(harness.state.audits.some((a) => a.action === 'REFRESH_TOKEN_REUSE_DETECTED')).toBe(
      true
    );

    // Winner's rotated token is also revoked because concurrent reuse tripped family revocation.
    await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: winner.body.refreshToken })
      .expect(401);
  });

  it('revokes refresh family with 403 when account is disabled', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const stu = harness.state.users.get(harness.ids.studentId)!;
    harness.state.users.set(stu.id, { ...stu, isActive: false });

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.body.refreshToken })
      .expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    const tokens = [...harness.state.tokens.values()].filter((t) => t.userId === stu.id);
    expect(tokens.every((t) => t.revokedAt !== null)).toBe(true);
  });

  it('separates /login and /refresh limits, honors NAT token isolation, and trusts proxy XFF', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({
      env: {
        ...TEST_ENV,
        trustProxy: 1,
        authRateLimitMaxRequests: 2,
        refreshRateLimitMaxRequests: 3,
      },
      ...harness,
    });

    const natIp = '198.51.100.10';
    const otherIp = '198.51.100.20';

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', natIp)
      .send({ identifier: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', natIp)
      .send({ identifier: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);

    // 3rd /login from same NAT IP triggers authLimiter (429), but different XFF IP still succeeds.
    await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', natIp)
      .send({ identifier: 'student@campus.edu', password: 'WrongPassword!' })
      .expect(429);

    const otherLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', otherIp)
      .send({ identifier: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    expect(otherLogin.body.accessToken).toBeTruthy();

    // Even while /login is rate-limited on natIp, /refresh still succeeds using refreshLimiter.
    const refreshA = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', natIp)
      .send({ refreshToken: loginA.body.refreshToken })
      .expect(200);
    expect(refreshA.body.refreshToken).toBeTruthy();

    // Exhausting refreshLimiter for token A (max 3) on natIp must NOT starve student B behind same NAT.
    await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', natIp)
      .send({ refreshToken: loginA.body.refreshToken })
      .expect(401);
    await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', natIp)
      .send({ refreshToken: loginA.body.refreshToken })
      .expect(401);
    const throttled = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', natIp)
      .send({ refreshToken: loginA.body.refreshToken })
      .expect(429);
    expect(throttled.body.error.code).toBe('TOO_MANY_REQUESTS');

    const refreshB = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', natIp)
      .send({ refreshToken: loginB.body.refreshToken })
      .expect(200);
    expect(refreshB.body.accessToken).toBeTruthy();
  });

  it('isolates global rate-limit buckets per verified user behind shared campus NAT while throttling forged/anon traffic by IP', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({
      env: {
        ...TEST_ENV,
        trustProxy: 1,
        rateLimitMaxRequests: 2,
        authRateLimitMaxRequests: 20,
      },
      ...harness,
    });

    const natIp = '198.51.100.55';
    const stuLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', natIp)
      .send({ identifier: 'student@campus.edu', password: 'CampusPass!123' })
      .expect(200);
    const secondUserLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', natIp)
      .send({ identifier: 'hod@campus.edu', password: 'CampusPass!123' })
      .expect(200);

    // Exhaust student bucket (2 requests allowed) -> 3rd gets 429
    await request(app)
      .get('/api/v1/auth/me')
      .set('X-Forwarded-For', natIp)
      .set('Authorization', `Bearer ${stuLogin.body.accessToken as string}`)
      .expect(200);
    await request(app)
      .get('/api/v1/auth/me')
      .set('X-Forwarded-For', natIp)
      .set('Authorization', `Bearer ${stuLogin.body.accessToken as string}`)
      .expect(200);
    await request(app)
      .get('/api/v1/auth/me')
      .set('X-Forwarded-For', natIp)
      .set('Authorization', `Bearer ${stuLogin.body.accessToken as string}`)
      .expect(429);

    // HOD behind the exact same campus NAT IP still gets full independent verified-user quota!
    await request(app)
      .get('/api/v1/auth/me')
      .set('X-Forwarded-For', natIp)
      .set('Authorization', `Bearer ${secondUserLogin.body.accessToken as string}`)
      .expect(200);

    // Unauthenticated / forged tokens behind the same NAT IP share the strict IP bucket (already spent 2 logins on IP -> 429)
    await request(app)
      .get('/api/v1/auth/me')
      .set('X-Forwarded-For', natIp)
      .set('Authorization', 'Bearer forged.invalid.jwt')
      .expect(429);
  });

  it('blocks brute-force /refresh attempts with varying invalid refresh tokens per IP via 429', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({
      env: {
        ...TEST_ENV,
        trustProxy: 1,
        authRateLimitMaxRequests: 2,
        refreshRateLimitMaxRequests: 100,
      },
      ...harness,
    });

    const attackerIp = '198.51.100.77';
    // failedRefreshIpLimiter max is max(authRateLimitMaxRequests * 2, 4) = 4
    for (let i = 1; i <= 4; i += 1) {
      await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Forwarded-For', attackerIp)
        .send({ refreshToken: `varying-invalid-token-${i}-padding-entropy-bytes` })
        .expect(401);
    }

    const blocked = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', attackerIp)
      .send({ refreshToken: 'varying-invalid-token-5-padding-entropy-bytes' })
      .expect(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
