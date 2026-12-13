import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import { toUtcDate } from '../attendance/attendance.helpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { PushOutboxService } from '../notifications/pushOutbox.service';
import {
  assertCanManageClassSubstitution,
  formatSlotPeriodTag,
  validateSubstitutionRequest,
} from './substitutions.helpers';
import type { SubstitutionsRepository } from './substitutions.repository';
import type { CreateSubstitutionBody, ListSubstitutionsQuery } from './substitutions.schema';
import type { SubstitutionRecord } from './substitutions.types';

export interface SubstitutionsService {
  listSubstitutions(
    actor: AuthenticatedUser,
    query: ListSubstitutionsQuery
  ): Promise<readonly SubstitutionRecord[]>;
  createSubstitution(
    actor: AuthenticatedUser,
    body: CreateSubstitutionBody
  ): Promise<SubstitutionRecord>;
  cancelSubstitution(
    actor: AuthenticatedUser,
    substitutionId: string
  ): Promise<SubstitutionRecord>;
}

/** Coordinates HOD/Admin faculty substitutions, clash validation, audits, and notifications. */
export function createSubstitutionsService(
  repo: SubstitutionsRepository,
  pushOutbox?: Pick<PushOutboxService, 'triggerFlush'>
): SubstitutionsService {
  return {
    async listSubstitutions(actor, query) {
      const isAdmin = isCampusAdmin(actor);
      const isHod = actor.roles.includes('DEPARTMENT_ADMIN');
      if (!isAdmin && !isHod) {
        throw new ForbiddenError('Only department HOD or Campus Admin may list substitutions');
      }

      let departmentIds: readonly string[] | undefined;
      if (isAdmin) {
        departmentIds = query.departmentId ? [query.departmentId] : undefined;
      } else {
        const hodDepts = getHodDepartmentIds(actor);
        if (query.departmentId && !hodDepts.includes(query.departmentId)) {
          throw new ForbiddenError('HOD may only list substitutions within own department');
        }
        departmentIds = query.departmentId ? [query.departmentId] : hodDepts;
        if (departmentIds.length === 0) return [];
      }

      return repo.listSubstitutions({
        departmentIds,
        classId: query.classId,
        date: query.date ? toUtcDate(query.date) : undefined,
        status: query.status,
      });
    },

    async createSubstitution(actor, body) {
      const slot = await repo.findSlotWithContext(body.timetableSlotId);
      if (!slot) throw new NotFoundError('Timetable slot not found');
      assertCanManageClassSubstitution(actor, slot.departmentId);

      const sessionDate = toUtcDate(body.date);
      const [
        calendarDay,
        substituteFaculty,
        hasExistingAttendanceSession,
        existingStatus,
        conflictWindows,
      ] = await Promise.all([
        repo.resolveCalendarDayForDate(sessionDate, slot.departmentId),
        repo.findSubstituteCandidate(body.substituteFacultyId),
        repo.hasAttendanceSessionForSlotOnDate
          ? repo.hasAttendanceSessionForSlotOnDate(slot.id, sessionDate)
          : Promise.resolve(false),
        repo.findSlotSubstitutionStatus(slot.id, sessionDate),
        repo.findFacultyConflictWindowsOnDate(body.substituteFacultyId, slot.dayOrder, sessionDate),
      ]);

      const { originalFacultyId } = validateSubstitutionRequest({
        slot,
        dateStr: body.date,
        calendarDay,
        substituteFaculty,
        hasExistingAttendanceSession,
        existingStatusForSlotDate: existingStatus,
        conflictWindows,
      });

      const created = await repo.createInTransaction({
        actor,
        timetableSlotId: slot.id,
        dateStr: body.date,
        sessionDate,
        classId: slot.classId,
        classCode: slot.classCode,
        periodLabel: formatSlotPeriodTag(slot.periodNumber, slot.periodSpan),
        courseTitle: slot.courseTitle,
        originalFacultyId,
        substituteFacultyId: body.substituteFacultyId,
        reason: body.reason?.trim() || null,
        actorUserId: actor.id,
      });
      pushOutbox?.triggerFlush();
      return created;
    },

    async cancelSubstitution(actor, substitutionId) {
      const existing = await repo.findSubstitutionById(substitutionId);
      if (!existing) throw new NotFoundError('Substitution not found');
      assertCanManageClassSubstitution(actor, existing.departmentId);

      if (existing.status === 'CANCELLED') {
        throw new ConflictError('Substitution has already been cancelled');
      }

      const sessionDate = toUtcDate(existing.date);
      if (repo.hasAttendanceSessionForSlotOnDate) {
        const hasAttendance = await repo.hasAttendanceSessionForSlotOnDate(
          existing.timetableSlotId,
          sessionDate
        );
        if (hasAttendance) {
          throw new ConflictError(
            `Attendance has already been recorded for this class on ${existing.date}; substitution cannot be cancelled. Use attendance correction instead.`
          );
        }
      }

      const cancelled = await repo.cancelInTransaction({
        actor,
        substitutionId: existing.id,
        timetableSlotId: existing.timetableSlotId,
        sessionDate,
        originalFacultyId: existing.originalFacultyId,
        substituteFacultyId: existing.substituteFacultyId,
        classId: existing.classId,
        classCode: existing.classCode,
        dateStr: existing.date,
        periodLabel: formatSlotPeriodTag(existing.periodNumber, existing.periodSpan),
        courseTitle: existing.courseTitle,
        actorUserId: actor.id,
        cancelledAt: new Date(),
      });
      pushOutbox?.triggerFlush();
      return cancelled;
    },
  };
}
