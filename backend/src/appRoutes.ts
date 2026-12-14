import type { Express, RequestHandler } from 'express';

import type { AppEnv } from './config/env';
import { createAnnouncementsController } from './modules/announcements/announcements.controller';
import type { AnnouncementsRepository } from './modules/announcements/announcements.repository';
import { createAnnouncementsRoutes } from './modules/announcements/announcements.routes';
import { createAnnouncementsService } from './modules/announcements/announcements.service';
import { createAssignmentsController } from './modules/assignments/assignments.controller';
import type { AssignmentsRepository } from './modules/assignments/assignments.repository';
import { createAssignmentsRoutes } from './modules/assignments/assignments.routes';
import { createAssignmentsService } from './modules/assignments/assignments.service';
import { createAttendanceController } from './modules/attendance/attendance.controller';
import type { AttendanceRepository } from './modules/attendance/attendance.repository';
import { createAttendanceRoutes } from './modules/attendance/attendance.routes';
import { createAttendanceService } from './modules/attendance/attendance.service';
import { createAuthController } from './modules/auth/auth.controller';
import type { AuthRepository } from './modules/auth/auth.repository';
import { createAuthRoutes } from './modules/auth/auth.routes';
import { createAuthService } from './modules/auth/auth.service';
import { createCalendarController } from './modules/calendar/calendar.controller';
import type { CalendarRepository } from './modules/calendar/calendar.repository';
import { createCalendarRoutes } from './modules/calendar/calendar.routes';
import { createCalendarService } from './modules/calendar/calendar.service';
import { createClassesController } from './modules/classes/classes.controller';
import type { ClassesRepository } from './modules/classes/classes.repository';
import { createClassesRoutes } from './modules/classes/classes.routes';
import { createClassesService } from './modules/classes/classes.service';
import { createDepartmentsController } from './modules/departments/departments.controller';
import type { DepartmentsRepository } from './modules/departments/departments.repository';
import { createDepartmentsRoutes } from './modules/departments/departments.routes';
import { createDepartmentsService } from './modules/departments/departments.service';
import { createEventsController } from './modules/events/events.controller';
import type { EventsRepository } from './modules/events/events.repository';
import { createEventsRoutes } from './modules/events/events.routes';
import { createEventsService } from './modules/events/events.service';
import { createFilesController } from './modules/files/files.controller';
import type { FilesRepository } from './modules/files/files.repository';
import { createFilesRoutes } from './modules/files/files.routes';
import { createFilesService } from './modules/files/files.service';
import type { StorageProvider } from './modules/files/storage.interface';
import { createHealthController } from './modules/health/health.controller';
import type { HealthRepository } from './modules/health/health.repository';
import { createHealthRoutes } from './modules/health/health.routes';
import { createHealthService } from './modules/health/health.service';
import { createMaterialsController } from './modules/materials/materials.controller';
import type { MaterialsRepository } from './modules/materials/materials.repository';
import { createMaterialsRoutes } from './modules/materials/materials.routes';
import { createMaterialsService } from './modules/materials/materials.service';
import { createNotificationsController } from './modules/notifications/notifications.controller';
import type { NotificationsRepository } from './modules/notifications/notifications.repository';
import { createNotificationsRoutes } from './modules/notifications/notifications.routes';
import { createNotificationsService } from './modules/notifications/notifications.service';
import { createPushDevicesController } from './modules/notifications/pushDevices.controller';
import type { PushDevicesRepository } from './modules/notifications/pushDevices.repository';
import { createPushDevicesService } from './modules/notifications/pushDevices.service';
import type { PushOutboxService } from './modules/notifications/pushOutbox.service';
import type { Logger } from 'pino';
import { createRolesController } from './modules/roles/roles.controller';
import type { RolesRepository } from './modules/roles/roles.repository';
import { createRolesRoutes } from './modules/roles/roles.routes';
import { createRolesService } from './modules/roles/roles.service';
import { createSubstitutionsController } from './modules/substitutions/substitutions.controller';
import type { SubstitutionsRepository } from './modules/substitutions/substitutions.repository';
import { createSubstitutionsRoutes } from './modules/substitutions/substitutions.routes';
import { createSubstitutionsService } from './modules/substitutions/substitutions.service';
import { createTimetablesController } from './modules/timetables/timetables.controller';
import type { TimetablesRepository } from './modules/timetables/timetables.repository';
import { createTimetablesRoutes } from './modules/timetables/timetables.routes';
import { createTimetablesService } from './modules/timetables/timetables.service';
import { createUsersController } from './modules/users/users.controller';
import type { BulkUsersRepository } from './modules/users/users.bulkRepository';
import type { UsersRepository } from './modules/users/users.repository';
import { createUsersRoutes } from './modules/users/users.routes';
import { createUsersService } from './modules/users/users.service';

export interface DomainRouteRepos {
  readonly env: AppEnv;
  readonly logger?: Logger;
  readonly storage: StorageProvider;
  readonly requireAuth: RequestHandler;
  readonly authLimiter: RequestHandler;
  readonly refreshLimiter?: RequestHandler;
  readonly healthRepo: HealthRepository;
  readonly authRepo: AuthRepository;
  readonly rolesRepo: RolesRepository;
  readonly departmentsRepo: DepartmentsRepository;
  readonly classesRepo: ClassesRepository;
  readonly usersRepo: UsersRepository;
  readonly bulkUsersRepo?: BulkUsersRepository;
  readonly calendarRepo: CalendarRepository;
  readonly timetablesRepo: TimetablesRepository;
  readonly attendanceRepo: AttendanceRepository;
  readonly filesRepo: FilesRepository;
  readonly assignmentsRepo: AssignmentsRepository;
  readonly announcementsRepo: AnnouncementsRepository;
  readonly materialsRepo: MaterialsRepository;
  readonly notificationsRepo: NotificationsRepository;
  readonly substitutionsRepo?: SubstitutionsRepository;
  readonly eventsRepo?: EventsRepository;
  readonly pushDevicesRepo?: PushDevicesRepository;
  readonly pushOutboxService?: PushOutboxService;
}

/** Mounts all versioned domain API routers onto Express. */
export function mountDomainRoutes(app: Express, r: DomainRouteRepos): void {
  const auth = { requireAuth: r.requireAuth };
  app.use(
    createHealthRoutes(
      createHealthController(
        createHealthService(
          r.healthRepo,
          r.env,
          r.pushOutboxService ? () => r.pushOutboxService?.triggerWakeFlush() : undefined
        )
      )
    )
  );
  app.use(
    '/api/v1/auth',
    createAuthRoutes(createAuthController(createAuthService(r.authRepo, r.env)), {
      requireAuth: r.requireAuth,
      authLimiter: r.authLimiter,
      refreshLimiter: r.refreshLimiter,
    })
  );
  app.use(
    '/api/v1/roles',
    createRolesRoutes(createRolesController(createRolesService(r.rolesRepo)), auth)
  );
  app.use(
    '/api/v1/departments',
    createDepartmentsRoutes(
      createDepartmentsController(createDepartmentsService(r.departmentsRepo)),
      auth
    )
  );
  app.use(
    '/api/v1/classes',
    createClassesRoutes(createClassesController(createClassesService(r.classesRepo)), auth)
  );
  app.use(
    '/api/v1/users',
    createUsersRoutes(createUsersController(createUsersService(r.usersRepo, r.bulkUsersRepo)), auth)
  );
  app.use(
    '/api/v1/calendar',
    createCalendarRoutes(createCalendarController(createCalendarService(r.calendarRepo)), auth)
  );
  app.use(
    '/api/v1/timetables',
    createTimetablesRoutes(
      createTimetablesController(createTimetablesService(r.timetablesRepo, r.pushOutboxService)),
      auth
    )
  );
  if (r.substitutionsRepo) {
    app.use(
      '/api/v1/substitutions',
      createSubstitutionsRoutes(
        createSubstitutionsController(
          createSubstitutionsService(r.substitutionsRepo, r.pushOutboxService)
        ),
        auth
      )
    );
  }
  app.use(
    '/api/v1/attendance',
    createAttendanceRoutes(
      createAttendanceController(createAttendanceService(r.attendanceRepo, r.pushOutboxService)),
      auth
    )
  );
  app.use(
    '/api/v1/files',
    createFilesRoutes(createFilesController(createFilesService(r.filesRepo, r.storage)), auth)
  );
  app.use(
    '/api/v1/assignments',
    createAssignmentsRoutes(
      createAssignmentsController(
        createAssignmentsService(
          r.assignmentsRepo,
          r.storage,
          r.env.maxUploadBytes,
          r.pushOutboxService
        )
      ),
      { requireAuth: r.requireAuth, maxUploadBytes: r.env.maxUploadBytes }
    )
  );
  app.use(
    '/api/v1/materials',
    createMaterialsRoutes(
      createMaterialsController(
        createMaterialsService(r.materialsRepo, r.storage, r.env.maxUploadBytes)
      ),
      { requireAuth: r.requireAuth, maxUploadBytes: r.env.maxUploadBytes }
    )
  );
  app.use(
    '/api/v1/announcements',
    createAnnouncementsRoutes(
      createAnnouncementsController(
        createAnnouncementsService(r.announcementsRepo, r.storage, r.pushOutboxService)
      ),
      auth
    )
  );
  if (r.eventsRepo) {
    app.use(
      '/api/v1/events',
      createEventsRoutes(
        createEventsController(
          createEventsService(r.eventsRepo, r.storage, r.pushOutboxService)
        ),
        auth
      )
    );
  }
  app.use(
    '/api/v1/notifications',
    createNotificationsRoutes(
      createNotificationsController(createNotificationsService(r.notificationsRepo)),
      {
        requireAuth: r.requireAuth,
        ...(r.pushDevicesRepo
          ? {
              pushDevicesController: createPushDevicesController(
                createPushDevicesService(r.pushDevicesRepo, r.logger)
              ),
            }
          : {}),
      }
    )
  );
}
