import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { NotificationsRepository } from '../../src/modules/notifications/notifications.repository';
import type { NotificationRawRecord } from '../../src/modules/notifications/notifications.types';
import { createIntegrationRepositories } from './inMemoryRepos';
import { TEST_ENV } from './testFixtures';

function bearer(userId: string, roles: string[]) {
  return `Bearer ${signAccessToken({ userId, tokenVersion: 0, roles }, TEST_ENV)}`;
}

describe('Step 4b Notifications Pagination, Ownership & Role Isolation API', () => {
  it('enforces own-only listing, pagination, cross-user mark-read blocking (403), and mark-all isolation', async () => {
    const base = await createIntegrationRepositories();
    const userA = randomUUID();
    const userB = randomUUID();
    const noPermUser = randomUUID();
    const makeUser = (id: string, email: string, perms: string[]): UserWithPasswordRecord => ({
      id,
      email,
      fullName: email,
      passwordHash: 'x',
      isActive: true,
      tokenVersion: 0,
      mustRotatePassword: false,
      roles: ['STUDENT'],
      permissions: perms,
      assignments: [],
    });
    const users = new Map<string, UserWithPasswordRecord>([
      [userA, makeUser(userA, 'a@campus.edu', ['notification:read'])],
      [userB, makeUser(userB, 'b@campus.edu', ['notification:read'])],
      [noPermUser, makeUser(noPermUser, 'noperm@campus.edu', [])],
    ]);

    const t0 = Date.now();
    const store = new Map<string, NotificationRawRecord>([
      [
        '11111111-1111-4111-8111-111111111101',
        {
          id: '11111111-1111-4111-8111-111111111101',
          userId: userA,
          title: 'Notice 1',
          body: 'Oldest',
          targetKind: 'ANNOUNCEMENT',
          targetId: randomUUID(),
          isUnread: true,
          createdAt: new Date(t0 - 30_000),
        },
      ],
      [
        '11111111-1111-4111-8111-111111111102',
        {
          id: '11111111-1111-4111-8111-111111111102',
          userId: userA,
          title: 'Assignment 2',
          body: 'Middle',
          targetKind: 'ASSIGNMENT',
          targetId: randomUUID(),
          isUnread: true,
          createdAt: new Date(t0 - 20_000),
        },
      ],
      [
        '11111111-1111-4111-8111-111111111103',
        {
          id: '11111111-1111-4111-8111-111111111103',
          userId: userA,
          title: 'Timetable 3',
          body: 'Newest',
          targetKind: 'TIMETABLE',
          targetId: randomUUID(),
          isUnread: true,
          createdAt: new Date(t0 - 10_000),
        },
      ],
      [
        '22222222-2222-4222-8222-222222222201',
        {
          id: '22222222-2222-4222-8222-222222222201',
          userId: userB,
          title: 'User B Secret',
          body: 'Private attendance alert',
          targetKind: 'ATTENDANCE',
          targetId: randomUUID(),
          isUnread: true,
          createdAt: new Date(t0 - 5_000),
        },
      ],
    ]);

    const notificationsRepo: NotificationsRepository = {
      listForUser: (uid, query) => {
        const own = [...store.values()]
          .filter((r) => r.userId === uid)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        const unreadCount = own.filter((r) => r.isUnread).length;
        const filtered = query.unreadOnly ? own.filter((r) => r.isUnread) : own;
        const start = query.cursor
          ? filtered.findIndex((r) => r.id === query.cursor) + 1
          : query.offset;
        const slice = filtered.slice(start, start + query.limit + 1);
        const hasMore = slice.length > query.limit;
        const rows = hasMore ? slice.slice(0, query.limit) : slice;
        return Promise.resolve({
          rows,
          unreadCount,
          nextCursor: hasMore ? rows[rows.length - 1]!.id : null,
        });
      },
      findById: (id) => Promise.resolve(store.get(id) ?? null),
      markRead: (id) => {
        const cur = store.get(id);
        if (cur) store.set(id, { ...cur, isUnread: false });
        return Promise.resolve();
      },
      markAllRead: (uid) => {
        let count = 0;
        for (const [k, v] of store.entries()) {
          if (v.userId === uid && v.isUnread) {
            store.set(k, { ...v, isUnread: false });
            count += 1;
          }
        }
        return Promise.resolve(count);
      },
    };

    const app = createApp({
      env: TEST_ENV,
      authRepo: { ...base.authRepo, findUserById: (id) => Promise.resolve(users.get(id) ?? null) },
      notificationsRepo,
    });

    const tokA = bearer(userA, ['STUDENT']);
    const tokB = bearer(userB, ['STUDENT']);
    const tokNoPerm = bearer(noPermUser, ['STUDENT']);

    await request(app).get('/api/v1/notifications').expect(401);
    await request(app).get('/api/v1/notifications').set('Authorization', tokNoPerm).expect(403);
    await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', tokNoPerm)
      .expect(403);

    // Pagination & strict own-only listing (never exposes User B's notification)
    const p1 = await request(app)
      .get('/api/v1/notifications?limit=2')
      .set('Authorization', tokA)
      .expect(200);
    const body1 = p1.body as {
      notifications: { id: string; targetKind: string }[];
      unreadCount: number;
      nextCursor: string | null;
    };
    expect(body1.unreadCount).toBe(3);
    expect(body1.notifications.map((n) => n.id)).toEqual([
      '11111111-1111-4111-8111-111111111103',
      '11111111-1111-4111-8111-111111111102',
    ]);
    expect(body1.nextCursor).toBe('11111111-1111-4111-8111-111111111102');

    const p2 = await request(app)
      .get(`/api/v1/notifications?limit=2&cursor=${body1.nextCursor}`)
      .set('Authorization', tokA)
      .expect(200);
    const body2 = p2.body as { notifications: { id: string }[]; nextCursor: string | null };
    expect(body2.notifications.map((n) => n.id)).toEqual(['11111111-1111-4111-8111-111111111101']);
    expect(body2.nextCursor).toBeNull();

    // Cross-user mark-read blocked (403); missing notification -> 404
    await request(app)
      .post('/api/v1/notifications/11111111-1111-4111-8111-111111111103/read')
      .set('Authorization', tokB)
      .expect(403);
    await request(app)
      .post(`/api/v1/notifications/${randomUUID()}/read`)
      .set('Authorization', tokA)
      .expect(404);

    // Own mark-read succeeds (204) and decrements unreadCount; mark-all clears remaining A without touching B
    await request(app)
      .post('/api/v1/notifications/11111111-1111-4111-8111-111111111103/read')
      .set('Authorization', tokA)
      .expect(204);
    const readAllRes = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', tokA)
      .expect(200);
    expect((readAllRes.body as { updatedCount: number }).updatedCount).toBe(2);

    const bAfter = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', tokB)
      .expect(200);
    expect(
      (bAfter.body as { unreadCount: number; notifications: { id: string }[] }).unreadCount
    ).toBe(1);
    expect(
      (bAfter.body as { notifications: { id: string }[] }).notifications.map((n) => n.id)
    ).toEqual(['22222222-2222-4222-8222-222222222201']);
  });
});
