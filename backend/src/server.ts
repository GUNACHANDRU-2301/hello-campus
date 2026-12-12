import { createApp } from './app';
import { loadEnvFiles, parseEnv } from './config/env';
import { createLogger } from './lib/logger';
import { disconnectPrisma, getPrismaClient } from './lib/prisma';
import { createFcmMessagingClient } from './modules/notifications/fcmClient';
import { createPushOutboxRepository } from './modules/notifications/pushOutbox.repository';
import { createPushOutboxService } from './modules/notifications/pushOutbox.service';
import { createGracefulShutdownHandler, createPushOutboxWorker } from './modules/notifications/pushOutbox.worker';

function startServer(): void {
  loadEnvFiles();
  const env = parseEnv(process.env);
  const logger = createLogger(env);
  const prisma = getPrismaClient(env.databaseUrl);

  const fcmClient = createFcmMessagingClient(env, logger);
  const pushOutboxService = createPushOutboxService(
    createPushOutboxRepository(prisma),
    fcmClient,
    logger
  );
  const outboxWorker = fcmClient.isEnabled()
    ? createPushOutboxWorker(pushOutboxService, { logger })
    : null;

  const app = createApp({ env, logger, fcmClient, pushOutboxService });
  const listenHost = env.host ?? '0.0.0.0';
  const server = app.listen(env.port, listenHost, () => {
    logger.info(
      { host: listenHost, port: env.port, environment: env.nodeEnv },
      'Hello Campus backend listening'
    );
    outboxWorker?.start();
  });

  const shutdown = createGracefulShutdownHandler({
    server,
    outboxWorker,
    disconnectPrisma,
    logger,
  });

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled promise rejection');
  });

  // Verify initial DB reachability in log without blocking startup of /health probe.
  prisma.$queryRaw`SELECT 1`.catch((err: unknown) => {
    logger.warn({ err }, 'PostgreSQL unreachable at startup; /ready will report degraded until up');
  });
}

startServer();
