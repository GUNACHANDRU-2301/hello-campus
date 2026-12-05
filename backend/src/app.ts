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
import { createAssignmentsController } from './modules/assignments/assignments.controller';
import { createAnnouncementsController } from './modules/announcements/announcements.controller';
import {
  type AnnouncementsRepository,
  createAnnouncementsRepository,
} from './modules/announcements/announcements.repository';
import { createAnnouncementsRoutes } from './modules/announcements/announcements.routes';
import { createAnnouncementsService } from './modules/announcements/announcements.service';
import {
  type AssignmentsRepository,
  createAssignmentsRepository,
} from './modules/assignments/assignments.repository';
import { createAssignmentsRoutes } from './modules/assignments/assignments.routes';
import { createAssignmentsService } from './modules/assignments/assignments.service';
import { createAuthController } from './modules/auth/auth.controller';
import { type AuthRepository, createAuthRepository } from './modules/auth/auth.repository';
import { createAuthRoutes } from './modules/auth/auth.routes';
import { createAuthService } from './modules/auth/auth.service';
import { createAttendanceController } from './modules/attendance/attendance.controller';
import {
  type AttendanceRepository,
  createAttendanceRepository,
} from './modules/attendance/attendance.repository';
import { createAttendanceRoutes } from './modules/attendance/attendance.routes';
import { createAttendanceService } from './modules/attendance/attendance.service';
import { createFilesController } from './modules/files/files.controller';
import { createFilesRepository, type FilesRepository } from './modules/files/files.repository';
import { createFilesRoutes } from './modules/files/files.routes';
import { createFilesService } from './modules/files/files.service';
import { createLocalDiskStorage } from './modules/files/localDiskStorage';
import type { StorageProvider } from './modules/files/storage.interface';
import { createMaterialsController } from './modules/materials/materials.controller';
import {
  createMaterialsRepository,
  type MaterialsRepository,
} from './modules/materials/materials.repository';
import { createMaterialsRoutes } from './modules/materials/materials.routes';
import { createMaterialsService } from './modules/materials/materials.service';
import { createCalendarController } from './modules/calendar/calendar.controller';
import {
  createCalendarRepository,
  type CalendarRepository,
} from './modules/calendar/calendar.repository';
import { createCalendarRoutes } from './modules/calendar/calendar.routes';
import { createCalendarService } from './modules/calendar/calendar.service';
import { createClassesController } from './modules/classes/classes.controller';
import {
  createClassesRepository,
  type ClassesRepository,
} from './modules/classes/classes.repository';
import { createClassesRoutes } from './modules/classes/classes.routes';
import { createClassesService } from './modules/classes/classes.service';
import { createDepartmentsController } from './modules/departments/departments.controller';
import {
  createDepartmentsRepository,
  type DepartmentsRepository,
} from './modules/departments/departments.repository';
import { createDepartmentsRoutes } from './modules/departments/departments.routes';
import { createDepartmentsService } from './modules/departments/departments.service';
import { createHealthController } from './modules/health/health.controller';
import { createHealthRepository, type HealthRepository } from './modules/health/health.repository';
import { createHealthRoutes } from './modules/health/health.routes';
import { createHealthService } from './modules/health/health.service';
import { createRolesController } from './modules/roles/roles.controller';
import { createRolesRepository, type RolesRepository } from './modules/roles/roles.repository';
import { createRolesRoutes } from './modules/roles/roles.routes';
import { createRolesService } from './modules/roles/roles.service';
import { createTimetablesController } from './modules/timetables/timetables.controller';
import {
  createTimetablesRepository,
  type TimetablesRepository,
} from './modules/timetables/timetables.repository';
import { createTimetablesRoutes } from './modules/timetables/timetables.routes';
import { createTimetablesService } from './modules/timetables/timetables.service';
import { createUsersController } from './modules/users/users.controller';
import { createUsersRepository, type UsersRepository } from './modules/users/users.repository';
import { createUsersRoutes } from './modules/users/users.routes';
import { createUsersService } from './modules/users/users.service';

export interface AppDependencies {
  readonly env: AppEnv;
  readonly logger?: Logger;
  readonly healthRepo?: HealthRepository;
  readonly authRepo?: AuthRepository;
  readonly rolesRepo?: RolesRepository;
  readonly departmentsRepo?: DepartmentsRepository;
  readonly classesRepo?: ClassesRepository;
  readonly usersRepo?: UsersRepository;
  readonly calendarRepo?: CalendarRepository;
  readonly timetablesRepo?: TimetablesRepository;
  readonly attendanceRepo?: AttendanceRepository;
  readonly filesRepo?: FilesRepository;
  readonly assignmentsRepo?: AssignmentsRepository;
  readonly announcementsRepo?: AnnouncementsRepository;
  readonly materialsRepo?: MaterialsRepository;
  readonly storageProvider?: StorageProvider;
}

/** Assembles configured Express application with B1-B4b domain routes and auth guards. */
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
    deps.materialsRepo
  );
  const prisma = allMocked ? null : getPrismaClient(env.databaseUrl);
  const storage = deps.storageProvider ?? createLocalDiskStorage(env.uploadDir);

  const healthRepo = deps.healthRepo ?? createHealthRepository(prisma!);
  const authRepo = deps.authRepo ?? createAuthRepository(prisma!);
  const rolesRepo = deps.rolesRepo ?? createRolesRepository(prisma!);
  const departmentsRepo = deps.departmentsRepo ?? createDepartmentsRepository(prisma!);
  const classesRepo = deps.classesRepo ?? createClassesRepository(prisma!);
  const usersRepo = deps.usersRepo ?? createUsersRepository(prisma!);
  const calendarRepo = deps.calendarRepo ?? createCalendarRepository(prisma!);
  const timetablesRepo = deps.timetablesRepo ?? createTimetablesRepository(prisma!);
  const attendanceRepo = deps.attendanceRepo ?? createAttendanceRepository(prisma!);
  const filesRepo = deps.filesRepo ?? createFilesRepository(prisma!);
  const assignmentsRepo = deps.assignmentsRepo ?? createAssignmentsRepository(prisma!);
  const announcementsRepo = deps.announcementsRepo ?? createAnnouncementsRepository(prisma!);
  const materialsRepo = deps.materialsRepo ?? createMaterialsRepository(prisma!);

  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(createRequestLoggerMiddleware(logger));
  app.use(createCorsMiddleware(env));
  app.use(express.json({ limit: '1mb' }));

  const { globalLimiter, authLimiter } = createRateLimiters(env);
  app.use(globalLimiter);

  const requireAuth = createAuthMiddleware(authRepo, env);

  app.use(createHealthRoutes(createHealthController(createHealthService(healthRepo, env))));
  app.use(
    '/api/v1/auth',
    createAuthRoutes(createAuthController(createAuthService(authRepo, env)), {
      requireAuth,
      authLimiter,
    })
  );
  app.use(
    '/api/v1/roles',
    createRolesRoutes(createRolesController(createRolesService(rolesRepo)), { requireAuth })
  );
  app.use(
    '/api/v1/departments',
    createDepartmentsRoutes(
      createDepartmentsController(createDepartmentsService(departmentsRepo)),
      {
        requireAuth,
      }
    )
  );
  app.use(
    '/api/v1/classes',
    createClassesRoutes(createClassesController(createClassesService(classesRepo)), { requireAuth })
  );
  app.use(
    '/api/v1/users',
    createUsersRoutes(createUsersController(createUsersService(usersRepo)), { requireAuth })
  );
  app.use(
    '/api/v1/calendar',
    createCalendarRoutes(createCalendarController(createCalendarService(calendarRepo)), {
      requireAuth,
    })
  );
  app.use(
    '/api/v1/timetables',
    createTimetablesRoutes(createTimetablesController(createTimetablesService(timetablesRepo)), {
      requireAuth,
    })
  );
  app.use(
    '/api/v1/attendance',
    createAttendanceRoutes(createAttendanceController(createAttendanceService(attendanceRepo)), {
      requireAuth,
    })
  );
  app.use(
    '/api/v1/files',
    createFilesRoutes(createFilesController(createFilesService(filesRepo, storage)), {
      requireAuth,
    })
  );
  app.use(
    '/api/v1/assignments',
    createAssignmentsRoutes(
      createAssignmentsController(
        createAssignmentsService(assignmentsRepo, storage, env.maxUploadBytes)
      ),
      { requireAuth, maxUploadBytes: env.maxUploadBytes }
    )
  );
  app.use(
    '/api/v1/materials',
    createMaterialsRoutes(
      createMaterialsController(createMaterialsService(materialsRepo, storage, env.maxUploadBytes)),
      { requireAuth, maxUploadBytes: env.maxUploadBytes }
    )
  );
  app.use(
    '/api/v1/announcements',
    createAnnouncementsRoutes(
      createAnnouncementsController(createAnnouncementsService(announcementsRepo, storage)),
      { requireAuth }
    )
  );

  app.use(notFoundMiddleware);
  app.use(createErrorHandler(logger));

  return app;
}
