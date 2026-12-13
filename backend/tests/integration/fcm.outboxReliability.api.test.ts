import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { AnnouncementsRepository } from '../../src/modules/announcements/announcements.repository';
import type { AnnouncementRawRecord } from '../../src/modules/announcements/announcements.types';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { PushOutboxService } from '../../src/modules/notifications/pushOutbox.service';
import { createIntegrationRepositories } from './inMemoryRepos';
import { TEST_ENV } from './testFixtures';

function makeAnnouncementRow(id: string, authorUserId: string): AnnouncementRawRecord {
  return {
    id,
    title: 'Non-blocking Announcement',
    body: 'API response should return immediately.',
    category: 'ACADEMIC',
    priority: 'NORMAL',
    audience: 'ALL',
    targetClassId: null,
    targetClassIds: [],
    targetDepartmentId: null,
    targetClassDepartmentId: null,
    targetClassDepartmentIds: [],
    isPinned: false,
    publishedAt: new Date(),
    editedAt: null,
    deletedAt: null,
    deletedByUserId: null,
    eventTitle: null,
    registrationUrl: null,
    registrationDeadline: null,
    eventStart: null,
    eventEnd: null,
    venue: null,
    authorUserId,
    authorFacultyId: null,
    authorName: 'Admin',
    isReadByCaller: false,
    images: [],
    attachments: [],
  };
}

describe('FCM Outbox Wake Recovery & Non-blocking API Integration', () => {
  it('triggers wake flush on /ready when DB is up and on /api/v1 requests without delaying responses', async () => {
    const base = await createIntegrationRepositories();
    const triggerFlush = jest.fn();
    const triggerWakeFlush = jest.fn();
    const pushOutboxService: PushOutboxService = {
      flushPending: jest.fn().mockResolvedValue({
        processed: 0,
        sent: 0,
        failed: 0,
        retried: 0,
        skippedNoCredentials: 0,
        deactivatedTokens: 0,
        recoveredStale: 0,
      }),
      drainPending: jest.fn().mockResolvedValue({
        processed: 0,
        sent: 0,
        failed: 0,
        retried: 0,
        skippedNoCredentials: 0,
        deactivatedTokens: 0,
        recoveredStale: 0,
      }),
      triggerFlush,
      triggerWakeFlush,
      waitForIdle: jest.fn().mockResolvedValue(undefined),
    };

    const app = createApp({ env: TEST_ENV, ...base, pushOutboxService });

    await request(app).get('/health').expect(200);
    expect(triggerWakeFlush).not.toHaveBeenCalled();

    await request(app).get('/ready').expect(200);
    expect(triggerWakeFlush).toHaveBeenCalledTimes(1);

    base.state.dbUp = false;
    await request(app).get('/ready').expect(503);
    expect(triggerWakeFlush).toHaveBeenCalledTimes(1);
    expect(triggerFlush).not.toHaveBeenCalled();
  });

  it('does not block announcement creation when push outbox triggerFlush runs asynchronously', async () => {
    const base = await createIntegrationRepositories();
    const adminId = randomUUID();
    const adminUser: UserWithPasswordRecord = {
      id: adminId,
      email: 'collegeadmin@campus.edu',
      fullName: 'College Admin',
      passwordHash: 'x',
      isActive: true,
      tokenVersion: 0,
      mustRotatePassword: false,
      roles: ['COLLEGE_ADMIN'],
      permissions: ['announcement:write_college', 'announcement:read'],
      assignments: [],
    };
    base.state.users.set(adminId, adminUser);

    const announcementsRepo: AnnouncementsRepository = {
      findStudentScope: () => Promise.resolve(null),
      findFacultyScope: () => Promise.resolve(null),
      findClassDepartmentId: () => Promise.resolve(null),
      departmentExists: () => Promise.resolve(false),
      listVisibleAnnouncements: () => Promise.resolve([]),
      findAnnouncementById: () => Promise.resolve(null),
      markAnnouncementRead: () => Promise.resolve(),
      createInTransaction: () => Promise.resolve(makeAnnouncementRow(randomUUID(), adminId)),
      updateInTransaction: () => Promise.reject(new Error('unused')),
      softDeleteInTransaction: () => Promise.resolve(),
    };

    const triggerFlush = jest.fn(() => {
      // Non-blocking fire-and-forget: returns immediately while background drain could take seconds
    });
    const triggerWakeFlush = jest.fn();
    const pushOutboxService: PushOutboxService = {
      flushPending: jest.fn(),
      drainPending: jest.fn(),
      triggerFlush,
      triggerWakeFlush,
      waitForIdle: jest.fn().mockResolvedValue(undefined),
    };

    const app = createApp({
      env: TEST_ENV,
      ...base,
      announcementsRepo,
      pushOutboxService,
    });

    const token = signAccessToken(
      { userId: adminId, tokenVersion: 0, roles: ['COLLEGE_ADMIN'] },
      TEST_ENV
    );

    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Urgent Holiday',
        body: 'Campus closed tomorrow.',
        audience: 'all',
      })
      .expect(201);

    expect(triggerFlush).toHaveBeenCalledTimes(1);
    expect(triggerWakeFlush).toHaveBeenCalledTimes(1);
  });
});
