import { randomUUID } from 'node:crypto';

import { PrismaClient } from '@prisma/client';

import { createPushOutboxRepository } from '../../src/modules/notifications/pushOutbox.repository';
import {
  createPushOutboxService,
  OUTBOX_LEASE_MS,
  OUTBOX_MAX_ATTEMPTS,
} from '../../src/modules/notifications/pushOutbox.service';
import { loadSafeTestUrl } from './b3.db.helpers';

describe('Neon PostgreSQL Push Outbox Repository & Lease Reliability DB Tests', () => {
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];
  const createdOutboxIds: string[] = [];

  beforeAll(async () => {
    const testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    if (!prisma) return;
    if (createdOutboxIds.length > 0) {
      await prisma.pushDeliveryOutbox
        .deleteMany({ where: { id: { in: createdOutboxIds } } })
        .catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  }, 30_000);

  async function seedTestUsers(count: number, tag: string): Promise<string[]> {
    const users = Array.from({ length: count }, (_, idx) => ({
      id: randomUUID(),
      email: `outbox-db-${tag}-${idx}@campus.edu`,
      fullName: `Outbox Test User ${idx}`,
      passwordHash: 'not-used-in-outbox-test',
    }));
    await prisma.user.createMany({ data: users });
    const ids = users.map((u) => u.id);
    createdUserIds.push(...ids);
    return ids;
  }

  it('atomically claims PENDING rows with SKIP LOCKED across concurrent workers, recovers stale leases, guards expectedWorkerId, deactivates bad tokens, and drains >50 rows', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const repo = createPushOutboxRepository(prisma);
    const baseTime = new Date(Date.now() - 60_000);

    // 1. Create synthetic users & active/dead device tokens
    const [u1, u2] = await seedTestUsers(2, `${tag}-a`);
    const goodToken = `pg-good-tok-${tag}-${randomUUID()}`;
    const deadToken = `pg-dead-tok-${tag}-${randomUUID()}`;
    await prisma.fcmDeviceToken.createMany({
      data: [
        { userId: u1!, token: goodToken, platform: 'android', isActive: true },
        { userId: u1!, token: deadToken, platform: 'android', isActive: true },
        { userId: u2!, token: `pg-u2-tok-${tag}-${randomUUID()}`, platform: 'android', isActive: true },
      ],
    });

    // 2. Concurrent claimPendingBatch must never return the same row across workers, and skips future nextAttemptAt
    const concurrentIds: string[] = Array.from({ length: 10 }, () => randomUUID());
    const futureId: string = randomUUID();
    createdOutboxIds.push(...concurrentIds, futureId);

    await prisma.pushDeliveryOutbox.createMany({
      data: [
        ...concurrentIds.map((id, i) => ({
          id,
          userId: u1!,
          dedupeKey: `pg-conc-${tag}-${i}`,
          title: `Concurrent ${i}`,
          body: 'Atomic skip locked check',
          targetKind: 'ANNOUNCEMENT' as const,
          status: 'PENDING' as const,
          attempts: 0,
          nextAttemptAt: new Date(baseTime.getTime() + i),
          createdAt: new Date(Date.UTC(2020, 0, 1, 0, 0, 1, i)),
        })),
        {
          id: futureId,
          userId: u1!,
          dedupeKey: `pg-future-${tag}`,
          title: 'Future Retry',
          body: 'Not due yet',
          targetKind: 'ASSIGNMENT' as const,
          status: 'PENDING' as const,
          attempts: 1,
          nextAttemptAt: new Date(Date.now() + 600_000),
          createdAt: new Date(Date.UTC(2020, 0, 1, 0, 0, 0, 0)),
        },
      ],
    });

    const claimNow = new Date();
    const [claimA, claimB] = await Promise.all([
      repo.claimPendingBatch(6, claimNow, 'pg-worker-a'),
      repo.claimPendingBatch(6, claimNow, 'pg-worker-b'),
    ]);

    const claimedIdsA = claimA.map((r) => r.id).filter((id) => concurrentIds.includes(id));
    const claimedIdsB = claimB.map((r) => r.id).filter((id) => concurrentIds.includes(id));
    expect(claimedIdsA.length + claimedIdsB.length).toBe(10);
    expect(new Set([...claimedIdsA, ...claimedIdsB]).size).toBe(10);
    expect([...claimA, ...claimB].map((r) => r.id)).not.toContain(futureId);

    const dbClaimedRows = await prisma.pushDeliveryOutbox.findMany({
      where: { id: { in: concurrentIds } },
      select: { id: true, status: true, lockedAt: true, lockedBy: true },
    });
    expect(dbClaimedRows.every((r) => r.status === 'PROCESSING' && r.lockedAt !== null)).toBe(true);

    // 3. expectedWorkerId prevents stale worker from overwriting newer worker's result
    const targetId = concurrentIds[0]!;
    const actualOwner = claimedIdsA.includes(targetId) ? 'pg-worker-a' : 'pg-worker-b';
    const wrongOwner = actualOwner === 'pg-worker-a' ? 'pg-worker-b' : 'pg-worker-a';

    await repo.markOutboxResult(targetId, {
      status: 'FAILED',
      attempts: 99,
      nextAttemptAt: claimNow,
      lastError: 'wrong worker should be ignored',
      processedAt: claimNow,
      expectedWorkerId: wrongOwner,
    });
    const stillProcessing = await prisma.pushDeliveryOutbox.findUniqueOrThrow({
      where: { id: targetId },
    });
    expect(stillProcessing.status).toBe('PROCESSING');
    expect(stillProcessing.attempts).toBe(0);

    await repo.markOutboxResult(targetId, {
      status: 'SENT',
      attempts: 1,
      nextAttemptAt: claimNow,
      lastError: null,
      processedAt: claimNow,
      expectedWorkerId: actualOwner,
    });
    const markedSent = await prisma.pushDeliveryOutbox.findUniqueOrThrow({
      where: { id: targetId },
    });
    expect(markedSent.status).toBe('SENT');
    expect(markedSent.attempts).toBe(1);
    expect(markedSent.lockedAt).toBeNull();
    expect(markedSent.lockedBy).toBeNull();

    // Mark remaining 9 concurrent rows SENT so batch-65 drain below starts clean
    for (const row of [...claimA, ...claimB]) {
      if (row.id === targetId || !concurrentIds.includes(row.id)) continue;
      const owner = claimedIdsA.includes(row.id) ? 'pg-worker-a' : 'pg-worker-b';
      await repo.markOutboxResult(row.id, {
        status: 'SENT',
        attempts: 1,
        nextAttemptAt: claimNow,
        lastError: null,
        processedAt: claimNow,
        expectedWorkerId: owner,
      });
    }

    // 4. Stale PROCESSING lease recovery (recoverable + maxAttempts exhausted + fresh untouched)
    const staleRecoverId = randomUUID();
    const staleExhaustedId = randomUUID();
    const freshProcessingId = randomUUID();
    createdOutboxIds.push(staleRecoverId, staleExhaustedId, freshProcessingId);

    const staleLockedAt = new Date(Date.now() - OUTBOX_LEASE_MS - 10_000);
    const recoverNow = new Date();
    await prisma.pushDeliveryOutbox.createMany({
      data: [
        {
          id: staleRecoverId,
          userId: u2!,
          dedupeKey: `pg-stale-rec-${tag}`,
          title: 'Stale Recoverable',
          body: 'Should recover to PENDING',
          targetKind: 'TIMETABLE',
          status: 'PROCESSING',
          attempts: 1,
          nextAttemptAt: staleLockedAt,
          lockedAt: staleLockedAt,
          lockedBy: 'crashed-worker-1',
        },
        {
          id: staleExhaustedId,
          userId: u2!,
          dedupeKey: `pg-stale-exh-${tag}`,
          title: 'Stale Exhausted',
          body: 'Should mark FAILED',
          targetKind: 'TIMETABLE',
          status: 'PROCESSING',
          attempts: OUTBOX_MAX_ATTEMPTS - 1,
          nextAttemptAt: staleLockedAt,
          lockedAt: staleLockedAt,
          lockedBy: 'crashed-worker-2',
        },
        {
          id: freshProcessingId,
          userId: u2!,
          dedupeKey: `pg-fresh-${tag}`,
          title: 'Fresh In-Flight',
          body: 'Must not be recovered',
          targetKind: 'TIMETABLE',
          status: 'PROCESSING',
          attempts: 0,
          nextAttemptAt: recoverNow,
          lockedAt: recoverNow,
          lockedBy: 'active-worker',
        },
      ],
    });

    const recoveredCount = await repo.recoverStaleProcessing(
      new Date(recoverNow.getTime() - OUTBOX_LEASE_MS),
      recoverNow,
      OUTBOX_MAX_ATTEMPTS
    );
    expect(recoveredCount).toBeGreaterThanOrEqual(2);

    const [recRow, exhRow, freshRow] = await Promise.all([
      prisma.pushDeliveryOutbox.findUniqueOrThrow({ where: { id: staleRecoverId } }),
      prisma.pushDeliveryOutbox.findUniqueOrThrow({ where: { id: staleExhaustedId } }),
      prisma.pushDeliveryOutbox.findUniqueOrThrow({ where: { id: freshProcessingId } }),
    ]);
    expect(recRow).toMatchObject({ status: 'PENDING', attempts: 2, lockedAt: null, lockedBy: null });
    expect(exhRow).toMatchObject({
      status: 'FAILED',
      attempts: OUTBOX_MAX_ATTEMPTS,
      lockedAt: null,
      lockedBy: null,
    });
    expect(freshRow).toMatchObject({ status: 'PROCESSING', lockedBy: 'active-worker' });

    // Clean up freshProcessingId & recovered row before batch-65 drain test
    await repo.markOutboxResult(freshProcessingId, {
      status: 'SENT',
      attempts: 1,
      nextAttemptAt: recoverNow,
      lastError: null,
      processedAt: recoverNow,
      expectedWorkerId: 'active-worker',
    });

    // 5. Invalid token deactivation + draining >50 records in separate batches via service against PostgreSQL
    const batchIds = Array.from({ length: 64 }, () => randomUUID());
    createdOutboxIds.push(...batchIds);
    const batchNow = new Date(Date.now() - 5_000);
    await prisma.pushDeliveryOutbox.createMany({
      data: batchIds.map((id, idx) => ({
        id,
        userId: u1!,
        dedupeKey: `pg-batch65-${tag}-${idx}`,
        title: `Batch Notice ${idx}`,
        body: 'Drains >50 rows in PostgreSQL',
        targetKind: 'ANNOUNCEMENT' as const,
        status: 'PENDING' as const,
        attempts: 0,
        nextAttemptAt: new Date(batchNow.getTime() + idx),
        createdAt: new Date(Date.UTC(2020, 0, 2, 0, 0, 0, idx)),
      })),
    });

    const sendMulticast = jest.fn((input: { tokens: readonly string[] }) => {
      const hasDead = input.tokens.includes(deadToken);
      return Promise.resolve({
        successCount: input.tokens.includes(goodToken) ? 1 : input.tokens.length,
        failureCount: hasDead ? 1 : 0,
        invalidTokens: hasDead ? [deadToken] : [],
        hasTransientFailure: false,
        firstErrorMessage: hasDead ? 'messaging/registration-token-not-registered' : null,
      });
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });
    // Total due rows = 64 fresh + 1 recovered (staleRecoverId) = 65 -> requires 2 batches (50 + 15)
    const drainSummary = await service.drainPending({ batchSize: 50, maxBatches: 10 });
    expect(drainSummary.processed).toBeGreaterThanOrEqual(65);
    expect(drainSummary.sent).toBeGreaterThanOrEqual(65);
    expect(drainSummary.deactivatedTokens).toBeGreaterThanOrEqual(1);

    const [goodTokRow, deadTokRow, batchDbRows] = await Promise.all([
      prisma.fcmDeviceToken.findUniqueOrThrow({ where: { token: goodToken } }),
      prisma.fcmDeviceToken.findUniqueOrThrow({ where: { token: deadToken } }),
      prisma.pushDeliveryOutbox.findMany({
        where: { id: { in: [...batchIds, staleRecoverId] } },
        select: { status: true },
      }),
    ]);
    expect(goodTokRow.isActive).toBe(true);
    expect(deadTokRow.isActive).toBe(false);
    expect(deadTokRow.invalidatedAt).not.toBeNull();
    expect(batchDbRows.every((r) => r.status === 'SENT')).toBe(true);
  }, 240_000); // Extra headroom for >50 sequential roundtrips over high-RTT remote Neon
});
