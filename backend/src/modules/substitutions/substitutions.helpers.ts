import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import { periodsOverlap } from '../timetables/conflictDetector';
import type {
  FacultyConflictWindow,
  SubstituteFacultyCandidate,
  SubstitutionSlotContext,
} from './substitutions.types';

export function formatSlotPeriodTag(periodNumber: number, periodSpan: number): string {
  const endPeriod = periodNumber + Math.max(1, periodSpan) - 1;
  return periodSpan > 1 ? `P${periodNumber}-P${endPeriod}` : `P${periodNumber}`;
}

export function assertCanManageClassSubstitution(
  actor: AuthenticatedUser,
  departmentId: string
): void {
  if (isCampusAdmin(actor)) return;
  if (actor.roles.includes('DEPARTMENT_ADMIN')) {
    if (getHodDepartmentIds(actor).includes(departmentId)) return;
    throw new ForbiddenError('HOD may only manage substitutions for own department classes');
  }
  throw new ForbiddenError('Only department HOD or Campus Admin may manage substitutions');
}

export function validateSubstitutionRequest(params: {
  readonly slot: SubstitutionSlotContext | null;
  readonly dateStr: string;
  readonly calendarDay: { readonly dayOrder: number | null; readonly isHoliday: boolean } | null;
  readonly substituteFaculty: SubstituteFacultyCandidate | null;
  readonly hasExistingAttendanceSession?: boolean;
  readonly existingStatusForSlotDate: 'ACTIVE' | 'CANCELLED' | null;
  readonly conflictWindows: readonly FacultyConflictWindow[];
}): { readonly originalFacultyId: string } {
  const {
    slot,
    calendarDay,
    substituteFaculty,
    hasExistingAttendanceSession,
    existingStatusForSlotDate,
    conflictWindows,
  } = params;

  if (!slot) throw new NotFoundError('Timetable slot not found');
  if (slot.timetableStatus !== 'PUBLISHED') {
    throw new ForbiddenError('Substitutions are only allowed on published timetable slots');
  }
  if (slot.slotType === 'FREE') {
    throw new ValidationError('Substitutions cannot be created for FREE slots');
  }

  const originalFacultyId = slot.facultyIds[0];
  if (!originalFacultyId) {
    throw new ValidationError('Timetable slot has no assigned faculty to substitute');
  }

  if (calendarDay?.isHoliday) {
    throw new ValidationError('Cannot schedule a substitution on a declared holiday');
  }

  if (!substituteFaculty) {
    throw new NotFoundError('Substitute faculty profile not found');
  }
  if (!substituteFaculty.isActive) {
    throw new ValidationError('Substitute faculty account is inactive');
  }
  if (
    substituteFaculty.id === originalFacultyId ||
    slot.facultyIds.includes(substituteFaculty.id)
  ) {
    throw new ValidationError('Substitute faculty cannot be the same as the original faculty');
  }

  if (hasExistingAttendanceSession) {
    throw new ConflictError(
      `Attendance has already been recorded for this class on ${params.dateStr}; substitution cannot be assigned. Use attendance correction instead.`
    );
  }

  if (existingStatusForSlotDate === 'ACTIVE') {
    throw new ConflictError(
      `An active substitution already exists for this slot on ${params.dateStr}`
    );
  }

  const slotTag = formatSlotPeriodTag(slot.periodNumber, slot.periodSpan);
  for (const existing of conflictWindows) {
    if (existing.slotId === slot.id) continue;
    if (
      existing.dayOrder === slot.dayOrder &&
      periodsOverlap(
        slot.periodNumber,
        slot.periodSpan,
        existing.periodNumber,
        existing.periodSpan
      )
    ) {
      const conflictTag = formatSlotPeriodTag(existing.periodNumber, existing.periodSpan);
      const sourceLabel =
        existing.source === 'substitution' ? 'substitute assignment' : 'scheduled class';
      throw new ConflictError(
        `Faculty ${substituteFaculty.initials} already has a ${sourceLabel} (${existing.classCode} ${conflictTag}) overlapping ${slotTag} on Day ${slot.dayOrder}`
      );
    }
  }

  return { originalFacultyId };
}
