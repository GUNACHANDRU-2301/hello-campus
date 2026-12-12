import type { Logger } from 'pino';

import { OUTBOX_SHUTDOWN_TIMEOUT_MS, type PushOutboxService } from './pushOutbox.service';

export const DEFAULT_OUTBOX_POLL_INTERVAL_MS = 30_000;

export interface PushOutboxWorker {
  start(): void;
  stop(shutdownTimeoutMs?: number): Promise<void>;
}

/**
 * Periodic in-process outbox poller with immediate startup recovery.
 * Note: on sleeping hosts (e.g., Render free tier), timers pause while asleep;
 * startup recovery and request-wake triggers resume pending rows upon wakeup.
 */
export function createPushOutboxWorker(
  outboxService: Pick<PushOutboxService, 'triggerFlush' | 'waitForIdle'>,
  options: { readonly pollIntervalMs?: number; readonly logger?: Logger } = {}
): PushOutboxWorker {
  const pollIntervalMs = Math.max(
    1_000,
    Math.trunc(options.pollIntervalMs ?? DEFAULT_OUTBOX_POLL_INTERVAL_MS)
  );
  let timer: NodeJS.Timeout | null = null;

  return {
    start() {
      if (timer) return;
      outboxService.triggerFlush();
      timer = setInterval(() => {
        outboxService.triggerFlush();
      }, pollIntervalMs);
      timer.unref?.();
      options.logger?.info({ pollIntervalMs }, 'Push outbox periodic worker started');
    },

    async stop(shutdownTimeoutMs = OUTBOX_SHUTDOWN_TIMEOUT_MS) {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      await outboxService.waitForIdle(shutdownTimeoutMs);
      options.logger?.info('Push outbox periodic worker stopped');
    },
  };
}

/** Coordinates graceful HTTP server + outbox worker + Prisma shutdown sequencing. */
export function createGracefulShutdownHandler(deps: {
  readonly server: { close(cb: () => void): void };
  readonly outboxWorker: Pick<PushOutboxWorker, 'stop'> | null;
  readonly disconnectPrisma: () => Promise<void>;
  readonly logger?: Logger;
  readonly exit?: (code: number) => void;
}): (signal: string) => Promise<void> {
  let shuttingDown = false;
  const exitFn = deps.exit ?? ((code: number) => process.exit(code));

  return async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    deps.logger?.info({ signal }, 'Shutting down Hello Campus backend');
    try {
      await Promise.all([
        new Promise<void>((resolve) => deps.server.close(() => resolve())),
        deps.outboxWorker ? deps.outboxWorker.stop() : Promise.resolve(),
      ]);
    } finally {
      await deps.disconnectPrisma();
      exitFn(0);
    }
  };
}
