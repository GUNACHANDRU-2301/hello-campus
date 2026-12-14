import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { CreateEventTxInput } from '../../src/modules/events/events.mutations';
import type { EventsRepository } from '../../src/modules/events/events.repository';
import type { EventRawRecord } from '../../src/modules/events/events.types';
import type { StorageProvider } from '../../src/modules/files/storage.interface';
import { createIntegrationRepositories, TEST_ENV } from './inMemoryRepos';

function buildTinyPngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
}

function buildEventsHarness() {
  const deptA = randomUUID();
  const deptB = randomUUID();
  const clsA = randomUUID();
  const clsB = randomUUID();
  const facId = randomUUID();
  const facProfId = randomUUID();
  const hodAId = randomUUID();
  const hodBId = randomUUID();
  const stuAId = randomUUID();
  const stuBId = randomUUID();
  const caId = randomUUID();

  const mkUser = (
    id: string,
    roles: string[],
    permissions: string[],
    assignments: UserWithPasswordRecord['assignments'] = []
  ): UserWithPasswordRecord => ({
    id,
    email: `${id.slice(0, 6)}@campus.edu`,
    fullName: id.slice(0, 6),
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles,
    permissions,
    assignments,
  });

  const users = new Map<string, UserWithPasswordRecord>([
    [
      caId,
      mkUser(
        caId,
        ['COLLEGE_ADMIN'],
        [
          'event:read',
          'event:submit',
          'event:manage_department',
          'event:manage_college',
          'event:approve',
        ]
      ),
    ],
    [
      hodAId,
      mkUser(
        hodAId,
        ['DEPARTMENT_ADMIN'],
        ['event:read', 'event:submit', 'event:manage_department', 'event:approve'],
        [{ roleCode: 'DEPARTMENT_ADMIN', displayName: 'HOD', scopeType: 'DEPARTMENT', scopeId: deptA, isWebOnly: true }]
      ),
    ],
    [
      hodBId,
      mkUser(
        hodBId,
        ['DEPARTMENT_ADMIN'],
        ['event:read', 'event:submit', 'event:manage_department', 'event:approve'],
        [{ roleCode: 'DEPARTMENT_ADMIN', displayName: 'HOD', scopeType: 'DEPARTMENT', scopeId: deptB, isWebOnly: true }]
      ),
    ],
    [facId, mkUser(facId, ['FACULTY'], ['event:read', 'event:submit'])],
    [stuAId, mkUser(stuAId, ['STUDENT'], ['event:read'])],
    [stuBId, mkUser(stuBId, ['STUDENT'], ['event:read'])],
  ]);

  const events = new Map<string, EventRawRecord>();
  const savedKeys = new Set<string>();
  const deletedKeys: string[] = [];
  let failNextCreate = false;

  const storage: StorageProvider = {
    save(buf, ext) {
      const key = `${randomUUID()}.${ext}`;
      savedKeys.add(key);
      return Promise.resolve({
        storageProvider: 'local',
        storageKey: key,
        sizeBytes: buf.length,
        sha256: 'a'.repeat(64),
      });
    },
    readStream() {
      throw new Error('not used');
    },
    exists(key) {
      return Promise.resolve(savedKeys.has(key));
    },
    delete(key) {
      savedKeys.delete(key);
      deletedKeys.push(key);
      return Promise.resolve();
    },
  };

  const eventsRepo: EventsRepository = {
    listVisibleEvents: () => Promise.resolve([...events.values()].filter((e) => e.deletedAt === null)),
    findEventById: (id) => Promise.resolve(events.get(id) ?? null),
    listEventAudits: () => Promise.resolve([]),
    createEvent(input: CreateEventTxInput) {
      if (failNextCreate) {
        failNextCreate = false;
        return Promise.reject(new Error('Simulated DB insert failure'));
      }
      const id = randomUUID();
      const now = new Date();
      const row: EventRawRecord = {
        id,
        title: input.title,
        description: input.description,
        category: input.category,
        venue: input.venue,
        organizingDepartmentId: input.organizingDepartmentId,
        organizingDepartmentName: 'CSE',
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        isAllDay: input.isAllDay,
        isMultiDay: input.isMultiDay,
        registrationUrl: input.registrationUrl,
        workflowStatus: input.workflowStatus,
        statusReason: null,
        publishedAt: input.workflowStatus === 'PUBLISHED' ? now : null,
        publishedByUserId: input.workflowStatus === 'PUBLISHED' ? input.createdByUserId : null,
        visibility: input.visibility,
        targetDepartmentId: input.targetDepartmentId,
        targetDepartmentName: input.targetDepartmentId ? 'CSE' : null,
        targetClassIds: input.targetClassIds,
        targetClassDepartmentIds: input.targetClassIds.map((c) => (c === clsA ? deptA : deptB)),
        posterFileId: input.poster ? randomUUID() : null,
        posterFile: input.poster
          ? {
              id: randomUUID(),
              originalName: input.poster.originalName,
              detectedMimeType: input.poster.detectedMimeType,
              sizeBytes: input.poster.sizeBytes,
            }
          : null,
        attachments: input.attachments.map((a, idx) => ({
          id: randomUUID(),
          fileId: randomUUID(),
          sortOrder: idx,
          originalName: a.originalName,
          detectedMimeType: a.detectedMimeType,
          sizeBytes: a.sizeBytes,
        })),
        createdByUserId: input.createdByUserId,
        createdByName: 'Author',
        reviewedByUserId: null,
        reviewedAt: null,
        version: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      events.set(id, row);
      return Promise.resolve(row);
    },
    updateEvent() {
      return Promise.reject(new Error('not needed'));
    },
    async transitionEventStatus(input) {
      const cur = events.get(input.eventId);
      if (!cur || !input.allowedFrom.includes(cur.workflowStatus)) {
        const { ConflictError } = await import('../../src/errors/AppError');
        throw new ConflictError('Already transitioned');
      }
      const next: EventRawRecord = {
        ...cur,
        workflowStatus: input.nextStatus,
        statusReason: input.statusReason !== undefined ? input.statusReason : cur.statusReason,
        startsAt: input.schedule?.startsAt ?? cur.startsAt,
        endsAt: input.schedule?.endsAt ?? cur.endsAt,
        version: cur.version + 1,
      };
      events.set(cur.id, next);
      return next;
    },
    softDeleteEvent(id) {
      const cur = events.get(id);
      if (cur) events.set(id, { ...cur, deletedAt: new Date() });
      return Promise.resolve();
    },
    findStudentScope: (uid) =>
      Promise.resolve(uid === stuAId ? { classId: clsA, departmentId: deptA } : { classId: clsB, departmentId: deptB }),
    findFacultyScope: () =>
      Promise.resolve({
        facultyId: facProfId,
        departmentIds: [deptA],
        publishedClassIds: [clsA],
      }),
    findClassDepartmentId: (cid) => Promise.resolve(cid === clsA ? deptA : cid === clsB ? deptB : null),
    departmentExists: (did) => Promise.resolve(did === deptA || did === deptB),
  };

  return {
    deptA,
    deptB,
    clsA,
    clsB,
    users,
    facId,
    hodAId,
    hodBId,
    stuAId,
    stuBId,
    caId,
    eventsRepo,
    storage,
    savedKeys,
    deletedKeys,
    triggerCreateFailure: () => {
      failNextCreate = true;
    },
  };
}

describe('Campus Events API Workflow, Scoping & Storage Cleanup (Integration)', () => {
  it('enforces faculty request approval, HOD cross-dept 403, concurrent approve 409, and upload cleanup', async () => {
    const base = await createIntegrationRepositories();
    const fx = buildEventsHarness();
    const app = createApp({
      env: TEST_ENV,
      ...base,
      authRepo: {
        ...base.authRepo,
        findUserById: (id) => Promise.resolve(fx.users.get(id) ?? null),
      },
      eventsRepo: fx.eventsRepo,
      storageProvider: fx.storage,
    });

    const tok = (uid: string) =>
      signAccessToken({ userId: uid, tokenVersion: 0, roles: fx.users.get(uid)!.roles }, TEST_ENV);

    // Faculty cannot directly publish (403)
    await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${tok(fx.facId)}`)
      .send({
        title: 'Faculty Direct',
        description: 'Should not publish directly',
        venue: 'Hall 1',
        visibility: 'department',
        targetDepartmentId: fx.deptA,
        startsAtIso: '2026-12-20T04:00:00.000Z',
        endsAtIso: '2026-12-20T06:00:00.000Z',
        publish: true,
      })
      .expect(403);

    // Faculty submits draft -> PENDING_APPROVAL
    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${tok(fx.facId)}`)
      .send({
        title: 'AI Coding Jam',
        description: 'Department coding challenge',
        category: 'workshop',
        venue: 'Lab 2',
        visibility: 'department',
        targetDepartmentId: fx.deptA,
        startsAtIso: '2026-12-20T04:00:00.000Z',
        endsAtIso: '2026-12-20T06:00:00.000Z',
        submitForApproval: true,
      })
      .expect(201);
    const eventId = created.body.event.id as string;
    expect(created.body.event.workflowStatus).toBe('pending_approval');

    // Student cannot see pending approval events
    const stuBefore = await request(app)
      .get('/api/v1/events')
      .set('Authorization', `Bearer ${tok(fx.stuAId)}`)
      .expect(200);
    expect(stuBefore.body.events).toHaveLength(0);

    // Cross-dept HOD B cannot approve Dept A event (403); Faculty cannot self-approve (403)
    await request(app)
      .post(`/api/v1/events/${eventId}/approve`)
      .set('Authorization', `Bearer ${tok(fx.hodBId)}`)
      .expect(403);
    await request(app)
      .post(`/api/v1/events/${eventId}/approve`)
      .set('Authorization', `Bearer ${tok(fx.facId)}`)
      .expect(403);

    // Concurrent approvals -> 1 wins (200), 1 rejected cleanly with 409
    const [a1, a2] = await Promise.all([
      request(app).post(`/api/v1/events/${eventId}/approve`).set('Authorization', `Bearer ${tok(fx.hodAId)}`),
      request(app).post(`/api/v1/events/${eventId}/approve`).set('Authorization', `Bearer ${tok(fx.caId)}`),
    ]);
    expect([a1.status, a2.status].sort((x, y) => x - y)).toEqual([200, 409]);

    // Upload validation: spoofed PNG magic bytes rejected cleanly with 400
    await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${tok(fx.hodAId)}`)
      .field('title', 'Bad Poster')
      .field('description', 'Spoof test')
      .field('venue', 'Hall A')
      .field('visibility', 'department')
      .field('targetDepartmentId', fx.deptA)
      .field('startsAtIso', '2026-12-21T04:00:00.000Z')
      .field('endsAtIso', '2026-12-21T06:00:00.000Z')
      .attach('poster', Buffer.from('not-a-real-png'), 'fake.png')
      .expect(400);

    // DB transaction failure cleans up already-saved poster object
    fx.triggerCreateFailure();
    await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${tok(fx.hodAId)}`)
      .field('title', 'Orphan Cleanup')
      .field('description', 'Verify rollback deletes saved file')
      .field('venue', 'Hall A')
      .field('visibility', 'department')
      .field('targetDepartmentId', fx.deptA)
      .field('startsAtIso', '2026-12-21T04:00:00.000Z')
      .field('endsAtIso', '2026-12-21T06:00:00.000Z')
      .attach('poster', buildTinyPngBuffer(), 'poster.png')
      .expect(500);
    expect(fx.savedKeys.size).toBe(0);
    expect(fx.deletedKeys).toHaveLength(1);
  });
});
