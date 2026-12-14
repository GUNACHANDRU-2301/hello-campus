import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import type { DeletedEntityResult } from '../../lib/safeDeleteGuard';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { ClassDependenciesSummary } from './classes.dependencies';
import type { ClassesRepository, ClassSectionRecord } from './classes.repository';
import type { ClassQueryInput, CreateClassInput, UpdateClassInput } from './classes.schema';

export interface ClassesService {
  list(actor: AuthenticatedUser, query: ClassQueryInput): Promise<readonly ClassSectionRecord[]>;
  getById(actor: AuthenticatedUser, id: string): Promise<ClassSectionRecord>;
  getDependencies(actor: AuthenticatedUser, id: string): Promise<ClassDependenciesSummary>;
  create(actor: AuthenticatedUser, input: CreateClassInput): Promise<ClassSectionRecord>;
  update(
    actor: AuthenticatedUser,
    id: string,
    input: UpdateClassInput,
    requestId?: string
  ): Promise<ClassSectionRecord>;
  remove(actor: AuthenticatedUser, id: string, requestId?: string): Promise<DeletedEntityResult>;
}

/** Coordinates department-scoped class CRUD (HOD strictly within own department). */
export function createClassesService(repo: ClassesRepository): ClassesService {
  return {
    async list(actor, query) {
      if (query.departmentId) {
        assertDepartmentScope(actor, query.departmentId);
        return repo.list({ departmentIds: [query.departmentId] });
      }
      if (isCampusAdmin(actor)) return repo.list();
      return repo.list({ departmentIds: getHodDepartmentIds(actor) });
    },

    async getById(actor, id) {
      const cls = await repo.findById(id);
      if (!cls) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, cls.departmentId);
      return cls;
    },

    async getDependencies(actor, id) {
      const cls = await repo.findById(id);
      if (!cls) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, cls.departmentId);
      if (repo.getDependencies) {
        const summary = await repo.getDependencies(id);
        if (!summary) throw new NotFoundError('Class not found');
        return summary;
      }
      return {
        classId: cls.id,
        code: cls.code,
        name: cls.name,
        canDelete: true,
        totalDependencies: 0,
        summaryMessage: null,
        breakdown: {
          students: 0,
          roleAssignments: 0,
          timetableConfigs: 0,
          timetables: 0,
          slots: 0,
          facultyLinks: 0,
          substitutions: 0,
          attendanceSessions: 0,
          attendanceRecords: 0,
          assignments: 0,
          assignmentSubmissions: 0,
          materials: 0,
          announcements: 0,
          announcementTargets: 0,
          eventTargets: 0,
          notifications: 0,
          auditRecords: 0,
        },
      };
    },

    async create(actor, input) {
      if (!isCampusAdmin(actor)) {
        throw new ForbiddenError(
          'Only Super Admin and College Admin may create, update, or deactivate classes'
        );
      }
      assertDepartmentScope(actor, input.departmentId);
      return repo.create(input);
    },

    async update(actor, id, input, requestId) {
      if (!isCampusAdmin(actor)) {
        throw new ForbiddenError(
          'Only Super Admin and College Admin may create, update, or deactivate classes'
        );
      }
      const existing = await repo.findById(id);
      if (!existing) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, existing.departmentId);
      return repo.update(id, input, { actorUserId: actor.id, requestId });
    },

    async remove(actor, id, requestId) {
      if (!isCampusAdmin(actor)) {
        throw new ForbiddenError(
          'Only Super Admin and College Admin may create, update, deactivate, or delete classes'
        );
      }
      const existing = await repo.findById(id);
      if (!existing) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, existing.departmentId);
      return repo.remove({ actorUserId: actor.id, id, requestId });
    },
  };
}
