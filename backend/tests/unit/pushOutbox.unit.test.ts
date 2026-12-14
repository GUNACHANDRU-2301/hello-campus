import { PassThrough } from 'node:stream';

import type { NotificationTargetKind, PushDeliveryStatus } from '@prisma/client';

import { createLogger } from '../../src/lib/logger';
import {
  createFcmMessagingClient,
  sanitizeFcmErrorMessage,
} from '../../src/modules/notifications/fcmClient';
import type { PushOutboxRepository } from '../../src/modules/notifications/pushOutbox.repository';
import {
  computeNextAttemptAt,
  createPushOutboxService,
  OUTBOX_BASE_RETRY_MS,
  OUTBOX_LEASE_MS,
  OUTBOX_LEASE_RENEW_INTERVAL_MS,
  OUTBOX_MAX_ATTEMPTS,
  resolveAndroidChannelId,
} from '../../src/modules/notifications/pushOutbox.service';
import {
  createGracefulShutdownHandler,
  createPushOutboxWorker,
} from '../../src/modules/notifications/pushOutbox.worker';

interface InMemoryOutboxRow {
  id: string;
  userId: string;
  dedupeKey: string | null;
  title: string;
  body: string;
  targetKind: NotificationTargetKind;
  targetId: string | null;
  status: PushDeliveryStatus;
  attempts: number;
  nextAttemptAt: Date;
  lockedAt: Date | null;
  lockedBy: string | null;
  lastError: string | null;
  processedAt: Date | null;
  createdAt: Date;
}

function makeAtomicMemoryOutboxRepo(
  initialRows: InMemoryOutboxRow[],
  tokens: { id: string; userId: string; token: string; isActive: boolean }[]
): { repo: PushOutboxRepository; rows: InMemoryOutboxRow[] } {
  const rows = initialRows.map((r) => ({ ...r }));

  const repo: PushOutboxRepository = {
    recoverStaleProcessing(staleBefore, now, maxAttempts) {
      let recovered = 0;
      for (const row of rows) {
        if (
          row.status === 'PROCESSING' &&
          row.lockedAt !== null &&
          row.lockedAt.getTime() <= staleBefore.getTime()
        ) {
          const nextAttempts = row.attempts + 1;
          row.attempts = nextAttempts;
          row.lockedAt = null;
          row.lockedBy = null;
          row.nextAttemptAt = now;
          if (nextAttempts >= maxAttempts) {
            row.status = 'FAILED';
            row.processedAt = now;
            row.lastError = 'Stale processing lease exceeded max attempts';
          } else {
            row.status = 'PENDING';
            row.processedAt = null;
            row.lastError = 'Recovered stale processing lease';
          }
          recovered += 1;
        }
      }
      return Promise.resolve(recovered);
    },

    claimPendingBatch(limit, now, workerId = 'worker-default') {
      const due = rows
        .filter((r) => r.status === 'PENDING' && r.nextAttemptAt.getTime() <= now.getTime())
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit);

      return Promise.resolve(
        due.map((row) => {
          row.status = 'PROCESSING';
          row.lockedAt = now;
          row.lockedBy = workerId;
          return {
            id: row.id,
            userId: row.userId,
            dedupeKey: row.dedupeKey,
            title: row.title,
            body: row.body,
            targetKind: row.targetKind,
            targetId: row.targetId,
            attempts: row.attempts,
          };
        })
      );
    },

    renewProcessingLease(ids, lockedAt, workerId) {
      const set = new Set(ids);
      let count = 0;
      for (const row of rows) {
        if (set.has(row.id) && row.status === 'PROCESSING' && row.lockedBy === workerId) {
          row.lockedAt = lockedAt;
          count += 1;
        }
      }
      return Promise.resolve(count);
    },

    listActiveTokensForUsers(userIds) {
      const set = new Set(userIds);
      return Promise.resolve(
        tokens
          .filter((t) => t.isActive && set.has(t.userId))
          .map((t) => ({ id: t.id, userId: t.userId, token: t.token }))
      );
    },

    deactivateTokensByIds(tokenIds) {
      const set = new Set(tokenIds);
      let count = 0;
      for (const tok of tokens) {
        if (tok.isActive && set.has(tok.id)) {
          tok.isActive = false;
          count += 1;
        }
      }
      return Promise.resolve(count);
    },

    markOutboxResult(id, update) {
      const row = rows.find((r) => r.id === id);
      if (!row) return Promise.resolve();
      if (
        update.expectedWorkerId &&
        (row.status !== 'PROCESSING' || row.lockedBy !== update.expectedWorkerId)
      ) {
        return Promise.resolve();
      }
      row.status = update.status;
      row.attempts = update.attempts;
      row.nextAttemptAt = update.nextAttemptAt;
      row.lastError = update.lastError ? update.lastError.slice(0, 300) : null;
      row.processedAt = update.processedAt;
      row.lockedAt = null;
      row.lockedBy = null;
      return Promise.resolve();
    },

    markBatchSkippedNoCredentials(ids, now, expectedWorkerId) {
      const set = new Set(ids);
      let count = 0;
      for (const row of rows) {
        if (!set.has(row.id)) continue;
        if (expectedWorkerId && row.lockedBy !== expectedWorkerId) continue;
        if (row.status !== 'PENDING' && row.status !== 'PROCESSING') continue;
        row.status = 'SKIPPED_NO_CREDENTIALS';
        row.lastError = 'FCM credentials unavailable or disabled';
        row.processedAt = now;
        row.lockedAt = null;
        row.lockedBy = null;
        count += 1;
      }
      return Promise.resolve(count);
    },
  };

  return { repo, rows };
}

describe('FCM Client, Push Outbox Service & Logger Redaction', () => {
  it('keeps FCM disabled safely when FCM_ENABLED=false or credentials are missing', async () => {
    const disabled = createFcmMessagingClient({ fcm: { enabled: false } });
    expect(disabled.isEnabled()).toBe(false);
    expect(
      await disabled.sendMulticast({
        tokens: ['tok-1234567890'],
        title: 'Hi',
        body: 'Body',
        data: {},
        channelId: 'default',
      })
    ).toMatchObject({ successCount: 0, failureCount: 0 });

    const missingCreds = createFcmMessagingClient({ fcm: { enabled: true } });
    expect(missingCreds.isEnabled()).toBe(false);
  });

  it('redacts FCM device tokens and private keys in structured Pino logs and sanitizes error text', () => {
    const stream = new PassThrough();
    let output = '';
    stream.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    const logger = createLogger({ logLevel: 'info', nodeEnv: 'production' }, stream);
    logger.info(
      {
        fcmToken: 'secret-device-token-abc',
        previousToken: 'secret-old-token-xyz',
        firebasePrivateKey: 'secret-pem-material',
        userId: 'user-1',
      },
      'FCM test log'
    );
    expect(output).not.toContain('secret-device-token-abc');
    expect(output).not.toContain('secret-old-token-xyz');
    expect(output).not.toContain('secret-pem-material');
    expect(output).toContain('[REDACTED]');
    expect(output).toContain('user-1');

    const fakeToken = 'fcmInstanceId12345678901234:APA91bExampleSecretRegistrationTokenPayload12345';
    const sanitized = sanitizeFcmErrorMessage(`Failed for ${fakeToken}`);
    expect(sanitized).not.toContain(fakeToken);
    expect(sanitized).toContain('[REDACTED_TOKEN]');
  });

  it('maps target kinds to Android channels and handles sent, invalid-token deactivation, retry, and no-token rows', async () => {
    expect(resolveAndroidChannelId('ANNOUNCEMENT')).toBe('announcements');
    expect(resolveAndroidChannelId('ASSIGNMENT')).toBe('assignments');
    expect(resolveAndroidChannelId('TIMETABLE')).toBe('academic_updates');

    const markOutboxResult = jest.fn().mockResolvedValue(undefined);
    const deactivateTokensByIds = jest.fn().mockResolvedValue(1);
    const recoverStaleProcessing = jest.fn().mockResolvedValue(0);
    const repo: PushOutboxRepository = {
      recoverStaleProcessing,
      claimPendingBatch: jest.fn().mockResolvedValue([
        {
          id: 'out-sent',
          userId: 'u-1',
          dedupeKey: 'd1',
          title: 'Notice',
          body: 'Campus notice',
          targetKind: 'ANNOUNCEMENT',
          targetId: 'a-1',
          attempts: 0,
        },
        {
          id: 'out-retry',
          userId: 'u-2',
          dedupeKey: 'd2',
          title: 'Lab 1',
          body: 'Due Friday',
          targetKind: 'ASSIGNMENT',
          targetId: 'asg-1',
          attempts: 1,
        },
        {
          id: 'out-notok',
          userId: 'u-3',
          dedupeKey: 'd3',
          title: 'Timetable',
          body: 'Updated',
          targetKind: 'TIMETABLE',
          targetId: 'tt-1',
          attempts: 0,
        },
      ]),
      listActiveTokensForUsers: jest.fn().mockResolvedValue([
        { id: 'tok-good', userId: 'u-1', token: 'token-good-111111' },
        { id: 'tok-dead', userId: 'u-1', token: 'token-dead-222222' },
        { id: 'tok-temp', userId: 'u-2', token: 'token-temp-333333' },
      ]),
      deactivateTokensByIds,
      renewProcessingLease: jest.fn().mockResolvedValue(0),
      markOutboxResult,
      markBatchSkippedNoCredentials: jest.fn().mockResolvedValue(0),
    };

    const sendMulticast = jest
      .fn()
      .mockResolvedValueOnce({
        successCount: 1,
        failureCount: 1,
        invalidTokens: ['token-dead-222222'],
        hasTransientFailure: false,
        firstErrorMessage: 'messaging/registration-token-not-registered',
      })
      .mockResolvedValueOnce({
        successCount: 0,
        failureCount: 1,
        invalidTokens: [],
        hasTransientFailure: true,
        firstErrorMessage: 'messaging/unavailable: temporary',
      });

    const service = createPushOutboxService(repo, {
      isEnabled: () => true,
      sendMulticast,
    });

    const summary = await service.flushPending();
    expect(summary).toEqual({
      processed: 3,
      sent: 1,
      failed: 1,
      retried: 1,
      skippedNoCredentials: 0,
      deactivatedTokens: 1,
      recoveredStale: 0,
    });
    expect(recoverStaleProcessing).toHaveBeenCalledTimes(1);
    expect(deactivateTokensByIds).toHaveBeenCalledWith(['tok-dead'], expect.any(Date));
    expect(markOutboxResult).toHaveBeenCalledWith(
      'out-sent',
      expect.objectContaining({ status: 'SENT', attempts: 1, lastError: null })
    );
    expect(markOutboxResult).toHaveBeenCalledWith(
      'out-retry',
      expect.objectContaining({ status: 'PENDING', attempts: 2, processedAt: null })
    );
    expect(markOutboxResult).toHaveBeenCalledWith(
      'out-notok',
      expect.objectContaining({
        status: 'FAILED',
        attempts: 1,
        lastError: 'No active FCM device tokens',
      })
    );
  });

  it('drains batches larger than 50 across multiple iterations until empty', async () => {
    const baseTime = new Date('2026-12-12T06:00:00.000Z');
    const initialRows: InMemoryOutboxRow[] = Array.from({ length: 125 }, (_, i) => ({
      id: `out-${i + 1}`,
      userId: `u-${i + 1}`,
      dedupeKey: `ann:1`,
      title: 'Campus Alert',
      body: 'Large batch notification',
      targetKind: 'ANNOUNCEMENT',
      targetId: 'ann-1',
      status: 'PENDING',
      attempts: 0,
      nextAttemptAt: baseTime,
      lockedAt: null,
      lockedBy: null,
      lastError: null,
      processedAt: null,
      createdAt: new Date(baseTime.getTime() + i),
    }));
    const tokens = initialRows.map((r, i) => ({
      id: `tok-${i + 1}`,
      userId: r.userId,
      token: `device-token-${i + 1}`,
      isActive: true,
    }));

    const { repo, rows } = makeAtomicMemoryOutboxRepo(initialRows, tokens);
    const sendMulticast = jest.fn().mockResolvedValue({
      successCount: 1,
      failureCount: 0,
      invalidTokens: [],
      hasTransientFailure: false,
      firstErrorMessage: null,
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });
    const summary = await service.drainPending({
      batchSize: 50,
      nowProvider: () => new Date(baseTime.getTime() + 1000),
    });

    expect(summary).toEqual({
      processed: 125,
      sent: 125,
      failed: 0,
      retried: 0,
      skippedNoCredentials: 0,
      deactivatedTokens: 0,
      recoveredStale: 0,
    });
    expect(sendMulticast).toHaveBeenCalledTimes(125);
    expect(rows.every((r) => r.status === 'SENT')).toBe(true);
  });

  it('schedules transient retries with exponential backoff and stops at MAX_ATTEMPTS', async () => {
    const t0 = new Date('2026-12-12T06:00:00.000Z');
    const initialRows: InMemoryOutboxRow[] = [
      {
        id: 'out-backoff',
        userId: 'u-1',
        dedupeKey: 'k-backoff',
        title: 'Retry Test',
        body: 'Transient error',
        targetKind: 'ASSIGNMENT',
        targetId: 'asg-1',
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: t0,
        lockedAt: null,
        lockedBy: null,
        lastError: null,
        processedAt: null,
        createdAt: t0,
      },
    ];
    const { repo, rows } = makeAtomicMemoryOutboxRepo(initialRows, [
      { id: 'tok-1', userId: 'u-1', token: 'token-user-1-valid', isActive: true },
    ]);

    const sendMulticast = jest.fn().mockResolvedValue({
      successCount: 0,
      failureCount: 1,
      invalidTokens: [],
      hasTransientFailure: true,
      firstErrorMessage: 'messaging/unavailable: temporary outage',
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });

    // Attempt 1 -> PENDING + 30s backoff
    await service.flushPending({ now: t0 });
    expect(rows[0]).toMatchObject({
      status: 'PENDING',
      attempts: 1,
      nextAttemptAt: computeNextAttemptAt(1, t0),
      processedAt: null,
    });
    expect(rows[0]!.nextAttemptAt.getTime() - t0.getTime()).toBe(OUTBOX_BASE_RETRY_MS);

    // Before nextAttemptAt -> must NOT be claimed
    const early = await service.flushPending({ now: new Date(t0.getTime() + 10_000) });
    expect(early.processed).toBe(0);
    expect(sendMulticast).toHaveBeenCalledTimes(1);

    // Attempt 2..4 -> exponential backoff (60s, 120s, 240s)
    let cursor = rows[0]!.nextAttemptAt;
    for (let attempt = 2; attempt < OUTBOX_MAX_ATTEMPTS; attempt += 1) {
      await service.flushPending({ now: cursor });
      expect(rows[0]!.status).toBe('PENDING');
      expect(rows[0]!.attempts).toBe(attempt);
      const expectedDelay = OUTBOX_BASE_RETRY_MS * Math.pow(2, attempt - 1);
      expect(rows[0]!.nextAttemptAt.getTime() - cursor.getTime()).toBe(expectedDelay);
      cursor = rows[0]!.nextAttemptAt;
    }

    // Attempt 5 (MAX_ATTEMPTS) -> permanent FAILED
    await service.flushPending({ now: cursor });
    expect(rows[0]).toMatchObject({
      status: 'FAILED',
      attempts: OUTBOX_MAX_ATTEMPTS,
      processedAt: cursor,
    });
  });

  it('prevents duplicate sends across concurrent flushPending calls via atomic PROCESSING claims', async () => {
    const t0 = new Date('2026-12-12T06:00:00.000Z');
    const initialRows: InMemoryOutboxRow[] = Array.from({ length: 12 }, (_, i) => ({
      id: `concurrent-${i + 1}`,
      userId: `u-${i + 1}`,
      dedupeKey: `d-${i + 1}`,
      title: 'Concurrent Notice',
      body: 'Single delivery only',
      targetKind: 'TIMETABLE',
      targetId: 'tt-1',
      status: 'PENDING',
      attempts: 0,
      nextAttemptAt: t0,
      lockedAt: null,
      lockedBy: null,
      lastError: null,
      processedAt: null,
      createdAt: new Date(t0.getTime() + i),
    }));
    const tokens = initialRows.map((r, i) => ({
      id: `tok-c-${i + 1}`,
      userId: r.userId,
      token: `token-concurrent-${i + 1}`,
      isActive: true,
    }));

    const { repo, rows } = makeAtomicMemoryOutboxRepo(initialRows, tokens);
    const sentOutboxIds: string[] = [];
    const sendMulticast = jest.fn(async (input: { data: Readonly<Record<string, string>> }) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (input.data.outboxId) sentOutboxIds.push(input.data.outboxId);
      return {
        successCount: 1,
        failureCount: 0,
        invalidTokens: [],
        hasTransientFailure: false,
        firstErrorMessage: null,
      };
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });
    const [resA, resB] = await Promise.all([
      service.flushPending({ limit: 8, now: t0, workerId: 'worker-a' }),
      service.flushPending({ limit: 8, now: t0, workerId: 'worker-b' }),
    ]);

    expect(resA.sent + resB.sent).toBe(12);
    expect(sentOutboxIds).toHaveLength(12);
    expect(new Set(sentOutboxIds).size).toBe(12);
    expect(rows.every((r) => r.status === 'SENT' && r.lockedBy === null)).toBe(true);
  });

  it('recovers stale PROCESSING leases safely and blocks late zombie workers from overwriting results', async () => {
    const t0 = new Date('2026-12-12T06:00:00.000Z');
    const staleTime = new Date(t0.getTime() - OUTBOX_LEASE_MS - 5_000);
    const initialRows: InMemoryOutboxRow[] = [
      {
        id: 'stale-recoverable',
        userId: 'u-1',
        dedupeKey: 'k-stale-1',
        title: 'Recovered Notice',
        body: 'Lease timed out previously',
        targetKind: 'ANNOUNCEMENT',
        targetId: 'ann-1',
        status: 'PROCESSING',
        attempts: 1,
        nextAttemptAt: staleTime,
        lockedAt: staleTime,
        lockedBy: 'dead-worker-1',
        lastError: null,
        processedAt: null,
        createdAt: staleTime,
      },
      {
        id: 'stale-exhausted',
        userId: 'u-2',
        dedupeKey: 'k-stale-2',
        title: 'Poison Notice',
        body: 'Exceeded attempts via crashes',
        targetKind: 'ASSIGNMENT',
        targetId: 'asg-2',
        status: 'PROCESSING',
        attempts: OUTBOX_MAX_ATTEMPTS - 1,
        nextAttemptAt: staleTime,
        lockedAt: staleTime,
        lockedBy: 'dead-worker-2',
        lastError: null,
        processedAt: null,
        createdAt: staleTime,
      },
    ];

    const { repo, rows } = makeAtomicMemoryOutboxRepo(initialRows, [
      { id: 'tok-1', userId: 'u-1', token: 'token-u1-valid-1234', isActive: true },
    ]);

    const sendMulticast = jest.fn().mockResolvedValue({
      successCount: 1,
      failureCount: 0,
      invalidTokens: [],
      hasTransientFailure: false,
      firstErrorMessage: null,
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });
    const summary = await service.flushPending({ now: t0, workerId: 'live-worker' });

    expect(summary).toMatchObject({
      recoveredStale: 2,
      processed: 1,
      sent: 1,
    });
    expect(rows.find((r) => r.id === 'stale-recoverable')).toMatchObject({
      status: 'SENT',
      attempts: 3,
      lockedBy: null,
    });
    expect(rows.find((r) => r.id === 'stale-exhausted')).toMatchObject({
      status: 'FAILED',
      attempts: OUTBOX_MAX_ATTEMPTS,
      lastError: 'Stale processing lease exceeded max attempts',
      lockedBy: null,
    });

    // Late zombie worker must NOT overwrite the recovered SENT row
    await repo.markOutboxResult('stale-recoverable', {
      status: 'FAILED',
      attempts: 99,
      nextAttemptAt: t0,
      lastError: 'zombie error',
      processedAt: t0,
      expectedWorkerId: 'dead-worker-1',
    });
    expect(rows.find((r) => r.id === 'stale-recoverable')?.status).toBe('SENT');
  });

  it('coalesces concurrent triggerFlush calls, drains >50 non-blocking, and throttles triggerWakeFlush', async () => {
    const t0 = new Date(Date.now() - 1_000);
    const rowsData: InMemoryOutboxRow[] = Array.from({ length: 65 }, (_, i) => ({
      id: `coalesce-${i + 1}`,
      userId: `u-${i + 1}`,
      dedupeKey: `d-coal-${i + 1}`,
      title: 'Wake Notice',
      body: 'Coalesced drain',
      targetKind: 'ANNOUNCEMENT',
      targetId: 'ann-coal',
      status: 'PENDING',
      attempts: 0,
      nextAttemptAt: t0,
      lockedAt: null,
      lockedBy: null,
      lastError: null,
      processedAt: null,
      createdAt: new Date(t0.getTime() + i),
    }));
    const tokens = rowsData.map((r, i) => ({
      id: `tok-coal-${i + 1}`,
      userId: r.userId,
      token: `token-coal-${i + 1}`,
      isActive: true,
    }));

    const { repo, rows } = makeAtomicMemoryOutboxRepo(rowsData, tokens);
    const claimSpy = jest.spyOn(repo, 'claimPendingBatch');
    const sendMulticast = jest.fn().mockImplementation(async () => {
      await Promise.resolve();
      return {
        successCount: 1,
        failureCount: 0,
        invalidTokens: [],
        hasTransientFailure: false,
        firstErrorMessage: null,
      };
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });

    // Rapid triggers coalesce and do not block synchronously
    service.triggerFlush();
    service.triggerFlush();
    service.triggerFlush();

    for (let i = 0; i < 40 && rows.some((r) => r.status !== 'SENT'); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    expect(rows.every((r) => r.status === 'SENT')).toBe(true);
    expect(sendMulticast).toHaveBeenCalledTimes(65);

    // Subsequent wake triggers within cooldown window must be throttled
    claimSpy.mockClear();
    service.triggerWakeFlush(60_000);
    service.triggerWakeFlush(60_000);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(claimSpy).toHaveBeenCalledTimes(1);
  });

  it('renews processing leases on slow batches and schedules retries using fresh completion timestamps', async () => {
    let clockMs = Date.parse('2026-12-12T06:00:00.000Z');
    const t0 = new Date(clockMs);
    const initialRows: InMemoryOutboxRow[] = [
      {
        id: 'slow-1',
        userId: 'u-1',
        dedupeKey: 'k-slow-1',
        title: 'Slow 1',
        body: 'First',
        targetKind: 'ANNOUNCEMENT',
        targetId: 'ann-1',
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: t0,
        lockedAt: null,
        lockedBy: null,
        lastError: null,
        processedAt: null,
        createdAt: t0,
      },
      {
        id: 'slow-2',
        userId: 'u-2',
        dedupeKey: 'k-slow-2',
        title: 'Slow 2',
        body: 'Second',
        targetKind: 'ANNOUNCEMENT',
        targetId: 'ann-1',
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: t0,
        lockedAt: null,
        lockedBy: null,
        lastError: null,
        processedAt: null,
        createdAt: new Date(clockMs + 1),
      },
    ];
    const { repo, rows } = makeAtomicMemoryOutboxRepo(initialRows, [
      { id: 'tok-1', userId: 'u-1', token: 'token-slow-111111', isActive: true },
      { id: 'tok-2', userId: 'u-2', token: 'token-slow-222222', isActive: true },
    ]);
    const renewSpy = jest.spyOn(repo, 'renewProcessingLease');

    const sendMulticast = jest.fn().mockImplementation(async () => {
      clockMs += OUTBOX_LEASE_RENEW_INTERVAL_MS + 5_000;
      await Promise.resolve();
      return {
        successCount: 0,
        failureCount: 1,
        invalidTokens: [],
        hasTransientFailure: true,
        firstErrorMessage: 'messaging/unavailable: slow outage',
      };
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });
    await service.flushPending({ nowProvider: () => new Date(clockMs), workerId: 'slow-worker' });

    expect(renewSpy).toHaveBeenCalledWith(
      ['slow-2'],
      expect.any(Date),
      'slow-worker'
    );
    const secondCompletionMs = t0.getTime() + 2 * (OUTBOX_LEASE_RENEW_INTERVAL_MS + 5_000);
    expect(rows[1]!.nextAttemptAt.getTime()).toBe(secondCompletionMs + OUTBOX_BASE_RETRY_MS);
  });

  it('starts periodic worker with startup recovery, runs on interval, and stops cleanly', async () => {
    jest.useFakeTimers();
    try {
      const triggerFlush = jest.fn();
      const waitForIdle = jest.fn().mockResolvedValue(undefined);
      const worker = createPushOutboxWorker(
        { triggerFlush, waitForIdle },
        { pollIntervalMs: 10_000 }
      );

      worker.start();
      worker.start(); // idempotent
      expect(triggerFlush).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(25_000);
      expect(triggerFlush).toHaveBeenCalledTimes(3);

      await worker.stop();
      expect(waitForIdle).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(30_000);
      expect(triggerFlush).toHaveBeenCalledTimes(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it('waits for active drain completion on graceful SIGTERM shutdown before disconnecting Prisma', async () => {
    const events: string[] = [];
    const t0 = new Date(Date.now() - 1_000);
    const { repo, rows } = makeAtomicMemoryOutboxRepo(
      [
        {
          id: 'shutdown-1',
          userId: 'u-1',
          dedupeKey: 'k-sd-1',
          title: 'Shutdown Test',
          body: 'Finish before Prisma disconnect',
          targetKind: 'ANNOUNCEMENT',
          targetId: 'ann-sd',
          status: 'PENDING',
          attempts: 0,
          nextAttemptAt: t0,
          lockedAt: null,
          lockedBy: null,
          lastError: null,
          processedAt: null,
          createdAt: t0,
        },
      ],
      [{ id: 'tok-sd', userId: 'u-1', token: 'token-shutdown-1234', isActive: true }]
    );

    let releaseSend!: () => void;
    let markStarted!: () => void;
    const sendStarted = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const sendMulticast = jest.fn().mockImplementation(async () => {
      events.push('fcm:start');
      markStarted();
      await new Promise<void>((r) => {
        releaseSend = r;
      });
      events.push('fcm:done');
      return {
        successCount: 1,
        failureCount: 0,
        invalidTokens: [],
        hasTransientFailure: false,
        firstErrorMessage: null,
      };
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });
    const worker = createPushOutboxWorker(service, { pollIntervalMs: 60_000 });
    const shutdown = createGracefulShutdownHandler({
      server: {
        close(cb) {
          events.push('server:close');
          cb();
        },
      },
      outboxWorker: worker,
      disconnectPrisma: async () => {
        await Promise.resolve();
        events.push('prisma:disconnect');
      },
      exit: (code) => {
        events.push(`exit:${code}`);
      },
    });

    worker.start();
    await sendStarted;

    const shutdownPromise = shutdown('SIGTERM');
    await new Promise((r) => setTimeout(r, 20));
    expect(events).not.toContain('prisma:disconnect');

    releaseSend();
    await shutdownPromise;

    expect(rows[0]!.status).toBe('SENT');
    expect(events).toEqual([
      'fcm:start',
      'server:close',
      'fcm:done',
      'prisma:disconnect',
      'exit:0',
    ]);
  });

  it('skips FCM sendMulticast for an already-PROCESSING EVENT outbox row deleted by audience revocation', async () => {
    const t0 = new Date(Date.now() - 1_000);
    const { repo, rows } = makeAtomicMemoryOutboxRepo(
      [
        {
          id: 'evt-row-1',
          userId: 'u-1',
          dedupeKey: 'evt:pub:e1:v1',
          title: 'Campus Event',
          body: 'Audience changed before send',
          targetKind: 'EVENT',
          targetId: 'evt-1',
          status: 'PENDING',
          attempts: 0,
          nextAttemptAt: t0,
          lockedAt: null,
          lockedBy: null,
          lastError: null,
          processedAt: null,
          createdAt: t0,
        },
        {
          id: 'evt-row-2',
          userId: 'u-2',
          dedupeKey: 'evt:pub:e1:v1',
          title: 'Campus Event',
          body: 'Remains in audience',
          targetKind: 'EVENT',
          targetId: 'evt-1',
          status: 'PENDING',
          attempts: 0,
          nextAttemptAt: t0,
          lockedAt: null,
          lockedBy: null,
          lastError: null,
          processedAt: null,
          createdAt: t0,
        },
      ],
      [
        { id: 'tok-1', userId: 'u-1', token: 'token-revoked-u1', isActive: true },
        { id: 'tok-2', userId: 'u-2', token: 'token-allowed-u2', isActive: true },
      ]
    );

    const originalListTokens = repo.listActiveTokensForUsers.bind(repo);
    repo.listActiveTokensForUsers = async (userIds) => {
      // Simulate concurrent cleanupRevokedEventNotificationsTx deleting u-1's already-PROCESSING row
      const idx = rows.findIndex((r) => r.id === 'evt-row-1' && r.status === 'PROCESSING');
      if (idx >= 0) rows.splice(idx, 1);
      return originalListTokens(userIds);
    };

    const sendMulticast = jest.fn().mockResolvedValue({
      successCount: 1,
      failureCount: 0,
      invalidTokens: [],
      hasTransientFailure: false,
      firstErrorMessage: null,
    });

    const service = createPushOutboxService(repo, { isEnabled: () => true, sendMulticast });
    await service.flushPending({ workerId: 'worker-revoked-check' });

    expect(sendMulticast).toHaveBeenCalledTimes(1);
    expect(sendMulticast).toHaveBeenCalledWith(
      expect.objectContaining({ tokens: ['token-allowed-u2'], channelId: 'announcements' })
    );
    expect(rows.find((r) => r.id === 'evt-row-1')).toBeUndefined();
    expect(rows.find((r) => r.id === 'evt-row-2')?.status).toBe('SENT');
  });
});
