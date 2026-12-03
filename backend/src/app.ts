import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import type { AppEnv } from './config/env';
import { createErrorHandler, notFoundMiddleware } from './errors/errorHandler';
import { createLogger } from './lib/logger';
import { getPrismaClient } from './lib/prisma';
import { createAuthMiddleware } from './middleware/authMiddleware';
import { createCorsMiddleware } from './middleware/corsConfig';
import { createRateLimiters } from './middleware/rateLimiter';
import { createRequestLoggerMiddleware } from './middleware/requestLogger';
import { createAuthController } from './modules/auth/auth.controller';
import { type AuthRepository, createAuthRepository } from './modules/auth/auth.repository';
import { createAuthRoutes } from './modules/auth/auth.routes';
import { createAuthService } from './modules/auth/auth.service';
import { createHealthController } from './modules/health/health.controller';
import { createHealthRepository, type HealthRepository } from './modules/health/health.repository';
import { createHealthRoutes } from './modules/health/health.routes';
import { createHealthService } from './modules/health/health.service';
import { createRolesController } from './modules/roles/roles.controller';
import { createRolesRepository, type RolesRepository } from './modules/roles/roles.repository';
import { createRolesRoutes } from './modules/roles/roles.routes';
import { createRolesService } from './modules/roles/roles.service';

export interface AppDependencies {
  readonly env: AppEnv;
  readonly logger?: Logger;
  readonly healthRepo?: HealthRepository;
  readonly authRepo?: AuthRepository;
  readonly rolesRepo?: RolesRepository;
}

/** Assembles configured Express application with B1 infrastructure and B2 auth/RBAC routes. */
export function createApp(deps: AppDependencies): Express {
  const { env } = deps;
  const logger = deps.logger ?? createLogger(env);
  const prisma =
    deps.healthRepo && deps.authRepo && deps.rolesRepo ? null : getPrismaClient(env.databaseUrl);

  const healthRepo = deps.healthRepo ?? createHealthRepository(prisma!);
  const authRepo = deps.authRepo ?? createAuthRepository(prisma!);
  const rolesRepo = deps.rolesRepo ?? createRolesRepository(prisma!);

  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(createRequestLoggerMiddleware(logger));
  app.use(createCorsMiddleware(env));
  app.use(express.json({ limit: '1mb' }));

  const { globalLimiter, authLimiter } = createRateLimiters(env);
  app.use(globalLimiter);

  const requireAuth = createAuthMiddleware(authRepo, env);

  const healthController = createHealthController(createHealthService(healthRepo, env));
  const authController = createAuthController(createAuthService(authRepo, env));
  const rolesController = createRolesController(createRolesService(rolesRepo));

  app.use(createHealthRoutes(healthController));
  app.use('/api/v1/auth', createAuthRoutes(authController, { requireAuth, authLimiter }));
  app.use('/api/v1/roles', createRolesRoutes(rolesController, { requireAuth }));

  app.use(notFoundMiddleware);
  app.use(createErrorHandler(logger));

  return app;
}
