import type { NotificationTargetKind } from '@prisma/client';
import type { Logger } from 'pino';

import type { FcmMessagingClient } from './fcmClient';
import type {
  ActiveDeviceTokenRow,
  OutboxPendingRow,
  PushOutboxRepository,
} from './pushOutbox.repository';

const MAX_ATTEMPTS = 5;
const BASE_RETRY_MS = 30_000;

export interface PushDispatchSummary {
  readonly processed: number;
  readonly sent: number;
  readonly failed: number;
  readonly retried: number;
  readonly skippedNoCredentials: number;
  readonly deactivatedTokens: number;
}

export interface PushOutboxService {
  flushPending(options?: {
    readonly limit?: number;
    readonly markSkippedWhenDisabled?: boolean;
  }): Promise<PushDispatchSummary>;
  triggerFlush(): void;
}

export function resolveAndroidChannelId(targetKind: NotificationTargetKind): string {
  if (targetKind === 'ANNOUNCEMENT') return 'announcements';
  if (targetKind === 'ASSIGNMENT') return 'assignments';
  return 'academic_updates';
}

function computeNextAttemptAt(attempts: number, now: Date): Date {
  const delayMs = BASE_RETRY_MS * Math.pow(2, Math.max(0, attempts - 1));
  return new Date(now.getTime() + delayMs);
}

/** Coordinates batched FCM delivery from `push_delivery_outbox` with safe no-op when disabled. */
export function createPushOutboxService(
  repo: PushOutboxRepository,
  fcmClient: FcmMessagingClient,
  logger?: Logger
): PushOutboxService {
  async function processSingleRow(
    row: OutboxPendingRow,
    tokensForUser: readonly ActiveDeviceTokenRow[],
    now: Date
  ): Promise<{
    readonly outcome: 'sent' | 'failed' | 'retried';
    readonly invalidTokenIds: readonly string[];
  }> {
    if (tokensForUser.length === 0) {
      await repo.markOutboxResult(row.id, {
        status: 'FAILED',
        attempts: row.attempts + 1,
        nextAttemptAt: now,
        lastError: 'No active FCM device tokens',
        processedAt: now,
      });
      return { outcome: 'failed', invalidTokenIds: [] };
    }

    const res = await fcmClient.sendMulticast({
      tokens: tokensForUser.map((t) => t.token),
      title: row.title,
      body: row.body,
      channelId: resolveAndroidChannelId(row.targetKind),
      data: {
        targetKind: row.targetKind.toLowerCase(),
        ...(row.targetId ? { targetId: row.targetId } : {}),
        outboxId: row.id,
      },
    });

    const invalidTokenIds = res.invalidTokens
      .map((badToken) => tokensForUser.find((t) => t.token === badToken)?.id)
      .filter((id): id is string => Boolean(id));

    const nextAttempts = row.attempts + 1;
    if (res.successCount > 0) {
      await repo.markOutboxResult(row.id, {
        status: 'SENT',
        attempts: nextAttempts,
        nextAttemptAt: now,
        lastError: null,
        processedAt: now,
      });
      return { outcome: 'sent', invalidTokenIds };
    }

    const retryable = res.hasTransientFailure && nextAttempts < MAX_ATTEMPTS;
    await repo.markOutboxResult(row.id, {
      status: retryable ? 'PENDING' : 'FAILED',
      attempts: nextAttempts,
      nextAttemptAt: retryable ? computeNextAttemptAt(nextAttempts, now) : now,
      lastError: res.firstErrorMessage ?? 'FCM delivery failed',
      processedAt: retryable ? null : now,
    });
    return { outcome: retryable ? 'retried' : 'failed', invalidTokenIds };
  }

  return {
    async flushPending(options = {}) {
      const limit = options.limit ?? 50;
      const now = new Date();

      if (!fcmClient.isEnabled()) {
        if (options.markSkippedWhenDisabled) {
          const pending = await repo.claimPendingBatch(limit, now);
          const skipped = await repo.markBatchSkippedNoCredentials(
            pending.map((p) => p.id),
            now
          );
          return {
            processed: skipped,
            sent: 0,
            failed: 0,
            retried: 0,
            skippedNoCredentials: skipped,
            deactivatedTokens: 0,
          };
        }
        return {
          processed: 0,
          sent: 0,
          failed: 0,
          retried: 0,
          skippedNoCredentials: 0,
          deactivatedTokens: 0,
        };
      }

      const pending = await repo.claimPendingBatch(limit, now);
      if (pending.length === 0) {
        return {
          processed: 0,
          sent: 0,
          failed: 0,
          retried: 0,
          skippedNoCredentials: 0,
          deactivatedTokens: 0,
        };
      }

      const allTokens = await repo.listActiveTokensForUsers(pending.map((r) => r.userId));
      const tokensByUser = new Map<string, ActiveDeviceTokenRow[]>();
      for (const tok of allTokens) {
        const list = tokensByUser.get(tok.userId) ?? [];
        list.push(tok);
        tokensByUser.set(tok.userId, list);
      }

      let sent = 0;
      let failed = 0;
      let retried = 0;
      const invalidIds: string[] = [];

      for (const row of pending) {
        const result = await processSingleRow(row, tokensByUser.get(row.userId) ?? [], now);
        if (result.outcome === 'sent') sent += 1;
        else if (result.outcome === 'retried') retried += 1;
        else failed += 1;
        invalidIds.push(...result.invalidTokenIds);
      }

      const deactivatedTokens = await repo.deactivateTokensByIds(invalidIds, now);
      return {
        processed: pending.length,
        sent,
        failed,
        retried,
        skippedNoCredentials: 0,
        deactivatedTokens,
      };
    },

    triggerFlush() {
      if (!fcmClient.isEnabled()) return;
      void this.flushPending({ limit: 50 }).catch((err: unknown) => {
        logger?.warn(
          { errorMessage: err instanceof Error ? err.message : 'Unknown push flush error' },
          'Non-blocking push outbox flush failed'
        );
      });
    },
  };
}
