import { randomUUID } from 'node:crypto';

import type { NotificationTargetKind, PrismaClient, PushDeliveryStatus } from '@prisma/client';

export interface OutboxPendingRow {
  readonly id: string;
  readonly userId: string;
  readonly dedupeKey: string | null;
  readonly title: string;
  readonly body: string;
  readonly targetKind: NotificationTargetKind;
  readonly targetId: string | null;
  readonly attempts: number;
}

export interface ActiveDeviceTokenRow {
  readonly id: string;
  readonly userId: string;
  readonly token: string;
}

export interface OutboxResultUpdate {
  readonly status: PushDeliveryStatus;
  readonly attempts: number;
  readonly nextAttemptAt: Date;
  readonly lastError: string | null;
  readonly processedAt: Date | null;
  readonly expectedWorkerId?: string;
}

export interface PushOutboxRepository {
  recoverStaleProcessing(staleBefore: Date, now: Date, maxAttempts: number): Promise<number>;
  claimPendingBatch(
    limit: number,
    now: Date,
    workerId?: string
  ): Promise<readonly OutboxPendingRow[]>;
  renewProcessingLease(
    ids: readonly string[],
    lockedAt: Date,
    workerId: string
  ): Promise<number>;
  listActiveTokensForUsers(userIds: readonly string[]): Promise<readonly ActiveDeviceTokenRow[]>;
  deactivateTokensByIds(tokenIds: readonly string[], now: Date): Promise<number>;
  markOutboxResult(id: string, update: OutboxResultUpdate): Promise<void>;
  markBatchSkippedNoCredentials(
    ids: readonly string[],
    now: Date,
    expectedWorkerId?: string
  ): Promise<number>;
}

/** Prisma repository for atomic SKIP LOCKED outbox claiming, stale lease recovery, and token invalidation. */
export function createPushOutboxRepository(prisma: PrismaClient): PushOutboxRepository {
  return {
    recoverStaleProcessing(staleBefore, now, maxAttempts) {
      return prisma.$transaction((tx) =>
        tx.$executeRaw`
          WITH stale AS (
            SELECT id, attempts
            FROM push_delivery_outbox
            WHERE status = 'PROCESSING'::"PushDeliveryStatus"
              AND locked_at IS NOT NULL
              AND locked_at <= ${staleBefore}
            FOR UPDATE SKIP LOCKED
          )
          UPDATE push_delivery_outbox AS o
          SET status = CASE
                WHEN stale.attempts + 1 >= ${maxAttempts} THEN 'FAILED'::"PushDeliveryStatus"
                ELSE 'PENDING'::"PushDeliveryStatus"
              END,
              attempts = stale.attempts + 1,
              next_attempt_at = ${now},
              locked_at = NULL,
              locked_by = NULL,
              processed_at = CASE
                WHEN stale.attempts + 1 >= ${maxAttempts} THEN ${now}
                ELSE NULL
              END,
              last_error = CASE
                WHEN stale.attempts + 1 >= ${maxAttempts}
                  THEN 'Stale processing lease exceeded max attempts'
                ELSE 'Recovered stale processing lease'
              END,
              updated_at = ${now}
          FROM stale
          WHERE o.id = stale.id
        `
      );
    },

    claimPendingBatch(limit, now, workerId = randomUUID()) {
      const safeLimit = Math.max(1, Math.trunc(limit));
      const safeWorkerId = workerId.slice(0, 64);
      return prisma.$transaction((tx) =>
        tx.$queryRaw<OutboxPendingRow[]>`
          WITH due AS (
            SELECT id
            FROM push_delivery_outbox
            WHERE status = 'PENDING'::"PushDeliveryStatus"
              AND next_attempt_at <= ${now}
            ORDER BY created_at ASC
            LIMIT ${safeLimit}
            FOR UPDATE SKIP LOCKED
          )
          UPDATE push_delivery_outbox AS o
          SET status = 'PROCESSING'::"PushDeliveryStatus",
              locked_at = ${now},
              locked_by = ${safeWorkerId},
              updated_at = ${now}
          FROM due
          WHERE o.id = due.id
          RETURNING
            o.id,
            o.user_id AS "userId",
            o.dedupe_key AS "dedupeKey",
            o.title,
            o.body,
            o.target_kind::text AS "targetKind",
            o.target_id AS "targetId",
            o.attempts
        `
      );
    },

    async renewProcessingLease(ids, lockedAt, workerId) {
      if (ids.length === 0) return 0;
      const res = await prisma.pushDeliveryOutbox.updateMany({
        where: {
          id: { in: [...ids] },
          status: 'PROCESSING',
          lockedBy: workerId.slice(0, 64),
        },
        data: { lockedAt },
      });
      return res.count;
    },

    listActiveTokensForUsers(userIds) {
      if (userIds.length === 0) return Promise.resolve([]);
      return prisma.fcmDeviceToken.findMany({
        where: { userId: { in: [...new Set(userIds)] }, isActive: true },
        select: { id: true, userId: true, token: true },
      });
    },

    async deactivateTokensByIds(tokenIds, now) {
      if (tokenIds.length === 0) return 0;
      const res = await prisma.fcmDeviceToken.updateMany({
        where: { id: { in: [...new Set(tokenIds)] }, isActive: true },
        data: { isActive: false, invalidatedAt: now },
      });
      return res.count;
    },

    async markOutboxResult(id, update) {
      const data = {
        status: update.status,
        attempts: update.attempts,
        nextAttemptAt: update.nextAttemptAt,
        lastError: update.lastError ? update.lastError.slice(0, 300) : null,
        processedAt: update.processedAt,
        lockedAt: null,
        lockedBy: null,
      };
      if (update.expectedWorkerId) {
        await prisma.pushDeliveryOutbox.updateMany({
          where: {
            id,
            status: 'PROCESSING',
            lockedBy: update.expectedWorkerId.slice(0, 64),
          },
          data,
        });
        return;
      }
      await prisma.pushDeliveryOutbox.update({
        where: { id },
        data,
      });
    },

    async markBatchSkippedNoCredentials(ids, now, expectedWorkerId) {
      if (ids.length === 0) return 0;
      const res = await prisma.pushDeliveryOutbox.updateMany({
        where: {
          id: { in: [...ids] },
          status: { in: ['PENDING', 'PROCESSING'] },
          ...(expectedWorkerId ? { lockedBy: expectedWorkerId.slice(0, 64) } : {}),
        },
        data: {
          status: 'SKIPPED_NO_CREDENTIALS',
          lastError: 'FCM credentials unavailable or disabled',
          processedAt: now,
          lockedAt: null,
          lockedBy: null,
        },
      });
      return res.count;
    },
  };
}
