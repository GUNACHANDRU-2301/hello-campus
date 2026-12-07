import request from 'supertest';

import { createApp } from '../../src/app';
import { createIntegrationRepositories, TEST_ENV } from './inMemoryRepos';

describe('Health, CORS, Validation, and Rate Limit API (B1)', () => {
  it('returns /health 200 and /ready 200 when DB is up, 503 when DB is down', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const healthRes = await request(app).get('/health').expect(200);
    expect(healthRes.body).toMatchObject({ status: 'ok', service: 'hello-campus-backend' });
    expect(healthRes.headers['x-request-id']).toBeTruthy();

    await request(app).get('/ready').expect(200);

    harness.state.dbUp = false;
    const degraded = await request(app).get('/ready').expect(503);
    expect(degraded.body).toMatchObject({ status: 'degraded', database: 'down' });
  });

  it('enforces CORS allowlist for browser origins while allowing native no-Origin calls', async () => {
    const harness = await createIntegrationRepositories();
    const app = createApp({ env: TEST_ENV, ...harness });

    const allowed = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:8081')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:8081');

    await request(app).get('/health').set('Origin', 'https://evil.example').expect(403);
    await request(app).get('/health').expect(200);
  });

  it('returns structured 404 for unknown routes and 429 when rate limit triggers', async () => {
    const harness = await createIntegrationRepositories();
    const tightEnv = { ...TEST_ENV, rateLimitMaxRequests: 2 };
    const app = createApp({ env: tightEnv, ...harness });

    const missing = await request(app).get('/api/v1/does-not-exist').expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    // /health stays exempt for Render/UptimeRobot probes while /ready enforces global rate limit
    await request(app).get('/health').expect(200);
    await request(app).get('/ready').expect(200);
    const limited = await request(app).get('/ready').expect(429);
    expect(limited.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
