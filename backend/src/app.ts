import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import { mountDomainRoutes } from './appRoutes';
import type { AppEnv } from './config/env';
import { createErrorHandler, notFoundMiddleware } from './errors/errorHandler';
import { createLogger } from './lib/logger';
import { getPrismaClient } from './lib/prisma';
import { createAuthMiddleware } from './middleware/authMiddleware';
import { createCorsMiddleware } from './middleware/corsConfig';
import { createRateLimiters } from './middleware/rateLimiter';
import { createRequestLoggerMiddleware } from './middleware/requestLogger';
import {
  type AnnouncementsRepository,
  createAnnouncementsRepository,
} from './modules/announcements/announcements.repository';
import {
  type AssignmentsRepository,
  createAssignmentsRepository,
} from './modules/assignments/assignments.repository';
import {
  type AttendanceRepository,
  createAttendanceRepository,
} from './modules/attendance/attendance.repository';
import { type AuthRepository, createAuthRepository } from './modules/auth/auth.repository';
import {
  type CalendarRepository,
  createCalendarRepository,
} from './modules/calendar/calendar.repository';
import {
  type ClassesRepository,
  createClassesRepository,
} from './modules/classes/classes.repository';
import {
  type DepartmentsRepository,
  createDepartmentsRepository,
} from './modules/departments/departments.repository';
import { createEventsRepository, type EventsRepository } from './modules/events/events.repository';
import { createFilesRepository, type FilesRepository } from './modules/files/files.repository';
import { createConfiguredStorage } from './modules/files/storageFactory';
import type { StorageProvider } from './modules/files/storage.interface';
import { createHealthRepository, type HealthRepository } from './modules/health/health.repository';
import {
  type MaterialsRepository,
  createMaterialsRepository,
} from './modules/materials/materials.repository';
import {
  createFcmMessagingClient,
  type FcmMessagingClient,
} from './modules/notifications/fcmClient';
import {
  createNotificationsRepository,
  type NotificationsRepository,
} from './modules/notifications/notifications.repository';
import {
  createPushDevicesRepository,
  type PushDevicesRepository,
} from './modules/notifications/pushDevices.repository';
import { createPushOutboxRepository } from './modules/notifications/pushOutbox.repository';
import {
  createPushOutboxService,
  type PushOutboxService,
} from './modules/notifications/pushOutbox.service';
import { createRolesRepository, type RolesRepository } from './modules/roles/roles.repository';
import {
  type SubstitutionsRepository,
  createSubstitutionsRepository,
} from './modules/substitutions/substitutions.repository';
import { createTimetablesRepository, type TimetablesRepository } from './modules/timetables/timetables.repository';
import {
  type BulkUsersRepository,
  createBulkUsersRepository,
} from './modules/users/users.bulkRepository';
import { createUsersRepository, type UsersRepository } from './modules/users/users.repository';

export interface AppDependencies {
  readonly env: AppEnv;
  readonly logger?: Logger;
  readonly healthRepo?: HealthRepository;
  readonly authRepo?: AuthRepository;
  readonly rolesRepo?: RolesRepository;
  readonly departmentsRepo?: DepartmentsRepository;
  readonly classesRepo?: ClassesRepository;
  readonly usersRepo?: UsersRepository;
  readonly bulkUsersRepo?: BulkUsersRepository;
  readonly calendarRepo?: CalendarRepository;
  readonly timetablesRepo?: TimetablesRepository;
  readonly attendanceRepo?: AttendanceRepository;
  readonly filesRepo?: FilesRepository;
  readonly assignmentsRepo?: AssignmentsRepository;
  readonly announcementsRepo?: AnnouncementsRepository;
  readonly materialsRepo?: MaterialsRepository;
  readonly notificationsRepo?: NotificationsRepository;
  readonly substitutionsRepo?: SubstitutionsRepository;
  readonly eventsRepo?: EventsRepository;
  readonly pushDevicesRepo?: PushDevicesRepository;
  readonly fcmClient?: FcmMessagingClient;
  readonly pushOutboxService?: PushOutboxService;
  readonly storageProvider?: StorageProvider;
}

/** Assembles configured Express application with B1-B5 domain routes and auth guards. */
export function createApp(deps: AppDependencies): Express {
  const { env } = deps;
  const logger = deps.logger ?? createLogger(env);
  const allMocked = Boolean(
    deps.healthRepo &&
    deps.authRepo &&
    deps.rolesRepo &&
    deps.departmentsRepo &&
    deps.classesRepo &&
    deps.usersRepo &&
    deps.calendarRepo &&
    deps.timetablesRepo &&
    deps.attendanceRepo &&
    deps.filesRepo &&
    deps.assignmentsRepo &&
    deps.announcementsRepo &&
    deps.materialsRepo &&
    deps.notificationsRepo
  );
  const prisma = allMocked ? null : getPrismaClient(env.databaseUrl);
  const storage = deps.storageProvider ?? createConfiguredStorage(env);

  const authRepo = deps.authRepo ?? createAuthRepository(prisma!);
  const app = express();
  app.set('trust proxy', env.trustProxy ?? 1);
  app.use(helmet());
  app.use(createRequestLoggerMiddleware(logger));
  app.use(createCorsMiddleware(env));
  app.use(express.json({ limit: '1mb' }));

  const { globalLimiter, authLimiter, refreshLimiter } = createRateLimiters(env);
  app.use(globalLimiter);

  const fcmClient = deps.fcmClient ?? createFcmMessagingClient(env, logger);
  const pushOutboxService =
    deps.pushOutboxService ??
    (prisma
      ? createPushOutboxService(createPushOutboxRepository(prisma), fcmClient, logger)
      : undefined);

  if (pushOutboxService) {
    app.use('/api/v1', (_req, _res, next) => {
      pushOutboxService.triggerWakeFlush();
      next();
    });
  }

  mountDomainRoutes(app, {
    env,
    logger,
    storage,
    requireAuth: createAuthMiddleware(authRepo, env),
    authLimiter,
    refreshLimiter,
    healthRepo: deps.healthRepo ?? createHealthRepository(prisma!),
    authRepo,
    rolesRepo: deps.rolesRepo ?? createRolesRepository(prisma!),
    departmentsRepo: deps.departmentsRepo ?? createDepartmentsRepository(prisma!),
    classesRepo: deps.classesRepo ?? createClassesRepository(prisma!),
    usersRepo: deps.usersRepo ?? createUsersRepository(prisma!),
    bulkUsersRepo: deps.bulkUsersRepo ?? (prisma ? createBulkUsersRepository(prisma) : undefined),
    calendarRepo: deps.calendarRepo ?? createCalendarRepository(prisma!),
    timetablesRepo: deps.timetablesRepo ?? createTimetablesRepository(prisma!),
    substitutionsRepo:
      deps.substitutionsRepo ?? (prisma ? createSubstitutionsRepository(prisma) : undefined),
    eventsRepo: deps.eventsRepo ?? (prisma ? createEventsRepository(prisma) : undefined),
    attendanceRepo: deps.attendanceRepo ?? createAttendanceRepository(prisma!),
    filesRepo: deps.filesRepo ?? createFilesRepository(prisma!),
    assignmentsRepo: deps.assignmentsRepo ?? createAssignmentsRepository(prisma!),
    announcementsRepo: deps.announcementsRepo ?? createAnnouncementsRepository(prisma!),
    materialsRepo: deps.materialsRepo ?? createMaterialsRepository(prisma!),
    notificationsRepo: deps.notificationsRepo ?? createNotificationsRepository(prisma!),
    pushDevicesRepo:
      deps.pushDevicesRepo ?? (prisma ? createPushDevicesRepository(prisma) : undefined),
    pushOutboxService,
  });

  app.use(notFoundMiddleware);
  app.use(createErrorHandler(logger));

  return app;
}
