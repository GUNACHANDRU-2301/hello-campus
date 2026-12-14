import { randomUUID } from 'node:crypto';

import type { NotificationTargetKind } from '@prisma/client';
import type { Logger } from 'pino';

import { type FcmMessagingClient, sanitizeFcmErrorMessage } from './fcmClient';
import type {
  ActiveDeviceTokenRow,
  OutboxPendingRow,
  PushOutboxRepository,
} from './pushOutbox.repository';

export const OUTBOX_BATCH_SIZE = 50;
export const OUTBOX_MAX_BATCHES_PER_DRAIN = 20;
export const OUTBOX_MAX_ATTEMPTS = 5;
export const OUTBOX_BASE_RETRY_MS = 30_000;
export const OUTBOX_LEASE_MS = 120_000;
export const OUTBOX_LEASE_RENEW_INTERVAL_MS = 60_000;
export const OUTBOX_WAKE_COOLDOWN_MS = 30_000;
export const OUTBOX_SHUTDOWN_TIMEOUT_MS = 15_000;

export interface PushDispatchSummary {
  readonly processed: number;
  readonly sent: number;
  readonly failed: number;
  readonly retried: number;
  readonly skippedNoCredentials: number;
  readonly deactivatedTokens: number;
  readonly recoveredStale: number;
}

export interface FlushPendingOptions {
  readonly limit?: number;
  readonly markSkippedWhenDisabled?: boolean;
  readonly now?: Date;
  readonly nowProvider?: () => Date;
  readonly workerId?: string;
}

export interface DrainPendingOptions {
  readonly batchSize?: number;
  readonly maxBatches?: number;
  readonly markSkippedWhenDisabled?: boolean;
  readonly nowProvider?: () => Date;
  readonly workerId?: string;
}

export interface PushOutboxService {
  flushPending(options?: FlushPendingOptions): Promise<PushDispatchSummary>;
  drainPending(options?: DrainPendingOptions): Promise<PushDispatchSummary>;
  triggerFlush(): void;
  triggerWakeFlush(minCooldownMs?: number): void;
  waitForIdle(timeoutMs?: number): Promise<void>;
}

export function resolveAndroidChannelId(targetKind: NotificationTargetKind): string {
  if (targetKind === 'ANNOUNCEMENT' || targetKind === 'EVENT') return 'announcements';
  if (targetKind === 'ASSIGNMENT') return 'assignments';
  return 'academic_updates';
}

export function computeNextAttemptAt(attempts: number, now: Date): Date {
  const delayMs = OUTBOX_BASE_RETRY_MS * Math.pow(2, Math.max(0, attempts - 1));
  return new Date(now.getTime() + delayMs);
}

function emptySummary(recoveredStale = 0): PushDispatchSummary {
  return {
    processed: 0,
    sent: 0,
    failed: 0,
    retried: 0,
    skippedNoCredentials: 0,
    deactivatedTokens: 0,
    recoveredStale,
  };
}

/** Coordinates atomic FCM outbox claiming, batched draining, backoff retries, and lease recovery. */
export function createPushOutboxService(
  repo: PushOutboxRepository,
  fcmClient: FcmMessagingClient,
  logger?: Logger
): PushOutboxService {
  let activeDrain: Promise<void> | null = null;
  let retriggerRequested = false;
  let lastWakeTriggerMs = 0;
  let acceptingBackgroundWork = true;

  async function processSingleRow(
    row: OutboxPendingRow,
    tokensForUser: readonly ActiveDeviceTokenRow[],
    getNow: () => Date,
    workerId: string
  ): Promise<{
    readonly outcome: 'sent' | 'failed' | 'retried';
    readonly invalidTokenIds: readonly string[];
  }> {
    // Guard EVENT notifications right before dispatch in case visibility shrank or event was deleted while PROCESSING.
    if (row.targetKind === 'EVENT') {
      const stillOwned = await repo.renewProcessingLease([row.id], getNow(), workerId);
      if (stillOwned === 0) {
        return { outcome: 'failed', invalidTokenIds: [] };
      }
    }

    if (tokensForUser.length === 0) {
      const doneAt = getNow();
      await repo.markOutboxResult(row.id, {
        status: 'FAILED',
        attempts: row.attempts + 1,
        nextAttemptAt: doneAt,
        lastError: 'No active FCM device tokens',
        processedAt: doneAt,
        expectedWorkerId: workerId,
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

    const doneAt = getNow();
    const nextAttempts = row.attempts + 1;
    if (res.successCount > 0) {
      await repo.markOutboxResult(row.id, {
        status: 'SENT',
        attempts: nextAttempts,
        nextAttemptAt: doneAt,
        lastError: null,
        processedAt: doneAt,
        expectedWorkerId: workerId,
      });
      return { outcome: 'sent', invalidTokenIds };
    }

    const retryable = res.hasTransientFailure && nextAttempts < OUTBOX_MAX_ATTEMPTS;
    const safeError = res.firstErrorMessage
      ? sanitizeFcmErrorMessage(res.firstErrorMessage)
      : 'FCM delivery failed';
    await repo.markOutboxResult(row.id, {
      status: retryable ? 'PENDING' : 'FAILED',
      attempts: nextAttempts,
      nextAttemptAt: retryable ? computeNextAttemptAt(nextAttempts, doneAt) : doneAt,
      lastError: safeError,
      processedAt: retryable ? null : doneAt,
      expectedWorkerId: workerId,
    });
    return { outcome: retryable ? 'retried' : 'failed', invalidTokenIds };
  }

  async function runFlushSingleBatch(options: FlushPendingOptions = {}): Promise<PushDispatchSummary> {
    const limit = Math.max(1, Math.trunc(options.limit ?? OUTBOX_BATCH_SIZE));
    const getNow = () => options.now ?? options.nowProvider?.() ?? new Date();
    const claimNow = getNow();
    const workerId = (options.workerId ?? randomUUID()).slice(0, 64);

    if (!fcmClient.isEnabled()) {
      if (options.markSkippedWhenDisabled) {
        const pending = await repo.claimPendingBatch(limit, claimNow, workerId);
        const skipped = await repo.markBatchSkippedNoCredentials(
          pending.map((p) => p.id),
          getNow(),
          workerId
        );
        return { ...emptySummary(), processed: skipped, skippedNoCredentials: skipped };
      }
      return emptySummary();
    }

    const staleBefore = new Date(claimNow.getTime() - OUTBOX_LEASE_MS);
    const recoveredStale = await repo.recoverStaleProcessing(
      staleBefore,
      claimNow,
      OUTBOX_MAX_ATTEMPTS
    );

    const pending = await repo.claimPendingBatch(limit, claimNow, workerId);
    if (pending.length === 0) {
      return emptySummary(recoveredStale);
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
    let deactivatedTokens = 0;
    let lastLeaseRenewMs = claimNow.getTime();
    const invalidIds: string[] = [];

    try {
      for (let idx = 0; idx < pending.length; idx += 1) {
        const row = pending[idx]!;
        const loopNow = getNow();
        if (loopNow.getTime() - lastLeaseRenewMs >= OUTBOX_LEASE_RENEW_INTERVAL_MS) {
          const remainingIds = pending.slice(idx).map((r) => r.id);
          await repo.renewProcessingLease(remainingIds, loopNow, workerId);
          lastLeaseRenewMs = loopNow.getTime();
        }

        const result = await processSingleRow(
          row,
          tokensByUser.get(row.userId) ?? [],
          getNow,
          workerId
        );
        if (result.outcome === 'sent') sent += 1;
        else if (result.outcome === 'retried') retried += 1;
        else failed += 1;
        invalidIds.push(...result.invalidTokenIds);
      }
    } finally {
      if (invalidIds.length > 0) {
        deactivatedTokens = await repo.deactivateTokensByIds(invalidIds, getNow()).catch(() => 0);
      }
    }

    return {
      processed: pending.length,
      sent,
      failed,
      retried,
      skippedNoCredentials: 0,
      deactivatedTokens,
      recoveredStale,
    };
  }

  async function runDrainBatches(options: DrainPendingOptions = {}): Promise<PushDispatchSummary> {
    const batchSize = Math.max(1, Math.trunc(options.batchSize ?? OUTBOX_BATCH_SIZE));
    const maxBatches = Math.max(1, Math.trunc(options.maxBatches ?? OUTBOX_MAX_BATCHES_PER_DRAIN));

    let processed = 0;
    let sent = 0;
    let failed = 0;
    let retried = 0;
    let skippedNoCredentials = 0;
    let deactivatedTokens = 0;
    let recoveredStale = 0;

    for (let batchIdx = 0; batchIdx < maxBatches; batchIdx += 1) {
      const batch = await runFlushSingleBatch({
        limit: batchSize,
        markSkippedWhenDisabled: options.markSkippedWhenDisabled,
        nowProvider: options.nowProvider,
        workerId: options.workerId,
      });

      processed += batch.processed;
      sent += batch.sent;
      failed += batch.failed;
      retried += batch.retried;
      skippedNoCredentials += batch.skippedNoCredentials;
      deactivatedTokens += batch.deactivatedTokens;
      recoveredStale += batch.recoveredStale;

      if (!fcmClient.isEnabled() && !options.markSkippedWhenDisabled) break;
      if (batch.processed < batchSize) break;
    }

    const summary: PushDispatchSummary = {
      processed,
      sent,
      failed,
      retried,
      skippedNoCredentials,
      deactivatedTokens,
      recoveredStale,
    };

    if (summary.processed > 0 || summary.recoveredStale > 0) {
      logger?.info(summary, 'Push outbox drain completed');
    }
    return summary;
  }

  function scheduleCoalescedDrain(): void {
    if (!fcmClient.isEnabled() || !acceptingBackgroundWork) return;
    if (activeDrain) {
      retriggerRequested = true;
      return;
    }

    activeDrain = (async () => {
      try {
        do {
          retriggerRequested = false;
          await runDrainBatches();
        } while (retriggerRequested && acceptingBackgroundWork);
      } finally {
        activeDrain = null;
      }
    })().catch((err: unknown) => {
      activeDrain = null;
      logger?.warn(
        { errorMessage: err instanceof Error ? err.message : 'Unknown push flush error' },
        'Non-blocking push outbox flush failed'
      );
    });
  }

  return {
    flushPending: runFlushSingleBatch,
    drainPending: runDrainBatches,

    triggerFlush() {
      scheduleCoalescedDrain();
    },

    triggerWakeFlush(minCooldownMs = OUTBOX_WAKE_COOLDOWN_MS) {
      if (!fcmClient.isEnabled() || !acceptingBackgroundWork) return;
      const nowMs = Date.now();
      if (nowMs - lastWakeTriggerMs < minCooldownMs) return;
      lastWakeTriggerMs = nowMs;
      scheduleCoalescedDrain();
    },

    async waitForIdle(timeoutMs = OUTBOX_SHUTDOWN_TIMEOUT_MS) {
      acceptingBackgroundWork = false;
      retriggerRequested = false;
      const deadlineMs = Date.now() + Math.max(0, timeoutMs);
      while (activeDrain) {
        const remainingMs = deadlineMs - Date.now();
        if (remainingMs <= 0) break;
        let timer: NodeJS.Timeout | undefined;
        await Promise.race([
          activeDrain,
          new Promise<void>((resolve) => {
            timer = setTimeout(resolve, remainingMs);
            timer.unref?.();
          }),
        ]);
        if (timer) clearTimeout(timer);
      }
    },
  };
}
