import { ForbiddenError } from '../../errors/AppError';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CalendarDayRecord, CalendarRepository } from './calendar.repository';
import type { CalendarRangeQueryInput, UpsertCalendarInput } from './calendar.schema';

export interface CalendarService {
  getToday(actor: AuthenticatedUser, dateStr?: string): Promise<CalendarDayRecord | null>;
  list(
    actor: AuthenticatedUser,
    query: CalendarRangeQueryInput
  ): Promise<readonly CalendarDayRecord[]>;
  upsert(actor: AuthenticatedUser, input: UpsertCalendarInput): Promise<CalendarDayRecord>;
}

/** Coordinates Day Order calendar reads and scoped Admin/HOD updates. */
export function createCalendarService(repo: CalendarRepository): CalendarService {
  return {
    async getToday(actor, dateStr) {
      const target = dateStr ?? new Date().toISOString().slice(0, 10);
      let deptId: string | null = null;
      if (actor.roles.includes('STUDENT')) {
        deptId = await repo.findStudentDepartmentId(actor.id);
      } else if (actor.roles.includes('DEPARTMENT_ADMIN')) {
        deptId = getHodDepartmentIds(actor)[0] ?? null;
      }
      if (actor.roles.includes('FACULTY')) {
        const departmentIds = await repo.findFacultyDepartmentIds(actor.id);
        return repo.resolveForDate(target, departmentIds);
      }
      return repo.resolveForDate(target, deptId);
    },

    async list(actor, query) {
      const fromDate = query.from ? new Date(`${query.from}T00:00:00.000Z`) : undefined;
      const toDate = query.to ? new Date(`${query.to}T00:00:00.000Z`) : undefined;

      if (query.departmentId) {
        if (actor.roles.includes('STUDENT') && !isCampusAdmin(actor)) {
          const ownDept = await repo.findStudentDepartmentId(actor.id);
          if (ownDept !== query.departmentId) {
            throw new ForbiddenError('Students cannot query another department calendar');
          }
        } else if (!isCampusAdmin(actor)) {
          assertDepartmentScope(actor, query.departmentId);
        }
        return repo.listRange({ fromDate, toDate, scopeKeys: ['CAMPUS', query.departmentId] });
      }

      if (isCampusAdmin(actor)) {
        return repo.listRange({ fromDate, toDate });
      }
      if (actor.roles.includes('DEPARTMENT_ADMIN')) {
        return repo.listRange({
          fromDate,
          toDate,
          scopeKeys: ['CAMPUS', ...getHodDepartmentIds(actor)],
        });
      }
      const ownDept = await repo.findStudentDepartmentId(actor.id);
      return repo.listRange({
        fromDate,
        toDate,
        scopeKeys: ownDept ? ['CAMPUS', ownDept] : ['CAMPUS'],
      });
    },

    upsert(actor, input) {
      if (!isCampusAdmin(actor)) {
        if (!input.departmentId) {
          throw new ForbiddenError('HOD may only set calendar entries for own department');
        }
        assertDepartmentScope(actor, input.departmentId);
      }
      return repo.upsert(actor.id, input);
    },
  };
}
