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

export interface PushOutboxRepository {
  claimPendingBatch(limit: number, now: Date): Promise<readonly OutboxPendingRow[]>;
  listActiveTokensForUsers(userIds: readonly string[]): Promise<readonly ActiveDeviceTokenRow[]>;
  deactivateTokensByIds(tokenIds: readonly string[], now: Date): Promise<number>;
  markOutboxResult(
    id: string,
    update: {
      readonly status: PushDeliveryStatus;
      readonly attempts: number;
      readonly nextAttemptAt: Date;
      readonly lastError: string | null;
      readonly processedAt: Date | null;
    }
  ): Promise<void>;
  markBatchSkippedNoCredentials(ids: readonly string[], now: Date): Promise<number>;
}

/** Prisma repository for claiming push outbox deliveries and invalidating dead FCM tokens. */
export function createPushOutboxRepository(prisma: PrismaClient): PushOutboxRepository {
  return {
    claimPendingBatch(limit, now) {
      return prisma.pushDeliveryOutbox.findMany({
        where: { status: 'PENDING', nextAttemptAt: { lte: now } },
        orderBy: [{ createdAt: 'asc' }],
        take: limit,
        select: {
          id: true,
          userId: true,
          dedupeKey: true,
          title: true,
          body: true,
          targetKind: true,
          targetId: true,
          attempts: true,
        },
      });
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
      await prisma.pushDeliveryOutbox.update({
        where: { id },
        data: {
          status: update.status,
          attempts: update.attempts,
          nextAttemptAt: update.nextAttemptAt,
          lastError: update.lastError ? update.lastError.slice(0, 300) : null,
          processedAt: update.processedAt,
        },
      });
    },

    async markBatchSkippedNoCredentials(ids, now) {
      if (ids.length === 0) return 0;
      const res = await prisma.pushDeliveryOutbox.updateMany({
        where: { id: { in: [...ids] }, status: 'PENDING' },
        data: {
          status: 'SKIPPED_NO_CREDENTIALS',
          lastError: 'FCM credentials unavailable or disabled',
          processedAt: now,
        },
      });
      return res.count;
    },
  };
}
