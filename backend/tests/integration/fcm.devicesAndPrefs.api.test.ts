import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferencesRecord,
  type PushDevicesRepository,
} from '../../src/modules/notifications/pushDevices.repository';
import { createIntegrationRepositories } from './inMemoryRepos';
import { TEST_ENV } from './testFixtures';

function bearer(userId: string, roles: string[]) {
  return `Bearer ${signAccessToken({ userId, tokenVersion: 0, roles }, TEST_ENV)}`;
}

function makeMemoryPushRepo(): {
  repo: PushDevicesRepository;
  tokens: Map<
    string,
    { id: string; userId: string; token: string; platform: string; deviceLabel: string | null; isActive: boolean; lastUsedAt: Date }
  >;
} {
  const tokens = new Map<
    string,
    { id: string; userId: string; token: string; platform: string; deviceLabel: string | null; isActive: boolean; lastUsedAt: Date }
  >();
  const prefs = new Map<string, NotificationPreferencesRecord>();

  const repo: PushDevicesRepository = {
    upsertDeviceToken(input) {
      const existing = tokens.get(input.token);
      const row = {
        id: existing?.id ?? randomUUID(),
        userId: input.userId,
        token: input.token,
        platform: input.platform,
        deviceLabel: input.deviceLabel ?? null,
        isActive: true,
        lastUsedAt: new Date(),
      };
      tokens.set(input.token, row);
      return Promise.resolve(row);
    },
    findTokenOwner(token) {
      const row = tokens.get(token);
      return Promise.resolve(row ? { id: row.id, userId: row.userId, isActive: row.isActive } : null);
    },
    deactivateOwnToken(userId, token) {
      const row = tokens.get(token);
      if (!row || row.userId !== userId || !row.isActive) return Promise.resolve(false);
      tokens.set(token, { ...row, isActive: false });
      return Promise.resolve(true);
    },
    getPreferences(userId) {
      return Promise.resolve(prefs.get(userId) ?? DEFAULT_NOTIFICATION_PREFERENCES);
    },
    upsertPreferences(userId, next) {
      prefs.set(userId, next);
      return Promise.resolve(next);
    },
  };
  return { repo, tokens };
}

describe('Phase 1 FCM Device Tokens & Notification Preferences API', () => {
  it('enforces auth, permissions, password-rotation guard, token ownership, and preference updates', async () => {
    const base = await createIntegrationRepositories();
    const { repo: pushDevicesRepo, tokens } = makeMemoryPushRepo();
    const userA = randomUUID();
    const userB = randomUUID();
    const pendingUser = randomUUID();
    const noPermUser = randomUUID();

    const makeUser = (
      id: string,
      email: string,
      perms: string[],
      mustRotatePassword = false
    ): UserWithPasswordRecord => ({
      id,
      email,
      fullName: email,
      passwordHash: 'x',
      isActive: true,
      tokenVersion: 0,
      mustRotatePassword,
      roles: ['STUDENT'],
      permissions: perms,
      assignments: [],
    });

    const users = new Map<string, UserWithPasswordRecord>([
      [userA, makeUser(userA, 'a@campus.edu', ['notification:read', 'fcm:register'])],
      [userB, makeUser(userB, 'b@campus.edu', ['notification:read', 'fcm:register'])],
      [pendingUser, makeUser(pendingUser, 'p@campus.edu', ['notification:read', 'fcm:register'], true)],
      [noPermUser, makeUser(noPermUser, 'n@campus.edu', [])],
    ]);

    const app = createApp({
      env: TEST_ENV,
      authRepo: { ...base.authRepo, findUserById: (id) => Promise.resolve(users.get(id) ?? null) },
      pushDevicesRepo,
    });

    const tokA = bearer(userA, ['STUDENT']);
    const tokB = bearer(userB, ['STUDENT']);
    const tokPending = bearer(pendingUser, ['STUDENT']);
    const tokNoPerm = bearer(noPermUser, ['STUDENT']);

    await request(app).post('/api/v1/notifications/devices').send({ token: 'fcm-token-123456' }).expect(401);
    await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', tokNoPerm)
      .send({ token: 'fcm-token-123456' })
      .expect(403);
    await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', tokPending)
      .send({ token: 'fcm-token-123456' })
      .expect(403);
    await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', tokA)
      .send({ token: 'bad token', platform: 'android' })
      .expect(400);

    // User A registers device token
    const regA = await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', tokA)
      .send({ token: 'fcm-shared-device-token-001', platform: 'android', deviceLabel: 'Pixel 8' })
      .expect(200);
    expect(regA.body.device).toMatchObject({ platform: 'android', deviceLabel: 'Pixel 8', isActive: true });
    expect(regA.body.device.token).toBeUndefined();
    expect(tokens.get('fcm-shared-device-token-001')?.userId).toBe(userA);

    // Shared device sign-in: User B registers same token -> ownership moves to User B
    await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', tokB)
      .send({ token: 'fcm-shared-device-token-001', platform: 'android' })
      .expect(200);
    expect(tokens.get('fcm-shared-device-token-001')?.userId).toBe(userB);

    // User A cannot unregister User B's token (403)
    await request(app)
      .post('/api/v1/notifications/devices/unregister')
      .set('Authorization', tokA)
      .send({ token: 'fcm-shared-device-token-001' })
      .expect(403);
    await request(app)
      .delete('/api/v1/notifications/devices')
      .set('Authorization', tokA)
      .send({ token: 'fcm-shared-device-token-001' })
      .expect(403);

    // User B refreshes token cleanly and deactivates old token
    const refreshB = await request(app)
      .post('/api/v1/notifications/devices/refresh')
      .set('Authorization', tokB)
      .send({
        token: 'fcm-rotated-device-token-002',
        previousToken: 'fcm-shared-device-token-001',
        platform: 'android',
      })
      .expect(200);
    expect(refreshB.body.previousDeactivated).toBe(true);
    expect(tokens.get('fcm-shared-device-token-001')?.isActive).toBe(false);
    expect(tokens.get('fcm-rotated-device-token-002')?.isActive).toBe(true);

    // User B unregisters own rotated token
    await request(app)
      .delete('/api/v1/notifications/devices')
      .set('Authorization', tokB)
      .send({ token: 'fcm-rotated-device-token-002' })
      .expect(204);
    expect(tokens.get('fcm-rotated-device-token-002')?.isActive).toBe(false);

    // Notification preferences GET (default true) & PUT
    const prefGet = await request(app)
      .get('/api/v1/notifications/preferences')
      .set('Authorization', tokA)
      .expect(200);
    expect(prefGet.body).toEqual({
      announcements: true,
      assignments: true,
      timetableAndAttendance: true,
    });

    await request(app)
      .put('/api/v1/notifications/preferences')
      .set('Authorization', tokA)
      .send({ announcements: true, assignments: false, timetableAndAttendance: true })
      .expect(200);
    const prefAfter = await request(app)
      .get('/api/v1/notifications/preferences')
      .set('Authorization', tokA)
      .expect(200);
    expect(prefAfter.body).toEqual({
      announcements: true,
      assignments: false,
      timetableAndAttendance: true,
    });
  });
});
