import type { AttendanceStatus } from '@prisma/client';

import { ATTENDANCE_RULES } from '../../config/attendanceRules';
import { ForbiddenError, ValidationError } from '../../errors/AppError';
import type {
  ApiAttendanceStatus,
  AttendanceAuditAction,
  StudentAttendanceSummaryDto,
  SubjectAttendanceSummaryDto,
} from './attendance.types';

const DB_TO_API_STATUS: Record<AttendanceStatus, ApiAttendanceStatus> = {
  PRESENT: 'present',
  ABSENT: 'absent',
  LATE: 'late',
  ON_DUTY: 'onDuty',
};

const API_TO_DB_STATUS: Record<ApiAttendanceStatus, AttendanceStatus> = {
  present: 'PRESENT',
  absent: 'ABSENT',
  late: 'LATE',
  onDuty: 'ON_DUTY',
};

/** Converts Prisma `AttendanceStatus` enum to mobile/API camelCase value. */
export function toApiAttendanceStatus(status: AttendanceStatus): ApiAttendanceStatus {
  return DB_TO_API_STATUS[status];
}

/** Converts mobile/API attendance status into Prisma `AttendanceStatus` enum. */
export function toDbAttendanceStatus(status: ApiAttendanceStatus): AttendanceStatus {
  return API_TO_DB_STATUS[status];
}

/** Counts PRESENT, LATE, and ON_DUTY as attended classes; ABSENT reduces attendance %. */
export function isAttendedStatus(status: AttendanceStatus): boolean {
  return status !== 'ABSENT';
}

/** Computes deadline timestamp (`submittedAt + editWindowHours`) for faculty edits. */
export function computeEditWindowDeadline(
  submittedAt: Date,
  editWindowHours: number = ATTENDANCE_RULES.editWindowHours
): Date {
  return new Date(submittedAt.getTime() + editWindowHours * 60 * 60 * 1000);
}

/** Returns true while `now` is at or before `editableUntil` (24-hour faculty edit cutoff). */
export function isWithinAttendanceEditWindow(editableUntil: Date, now: Date = new Date()): boolean {
  return now.getTime() <= editableUntil.getTime();
}

/** Parses `YYYY-MM-DD` into a normalized UTC midnight Date for `@db.Date` comparisons. */
export function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/** Returns today's `YYYY-MM-DD` string in UTC. */
export function resolveSessionDateString(dateStr?: string, now: Date = new Date()): string {
  return dateStr ?? now.toISOString().slice(0, 10);
}

/** Formats composite mobile session ID `<slotId>::YYYY-MM-DD` cleanly back into parts. */
export function splitCompositeSessionId(sessionOrSlotId: string): {
  readonly slotId: string;
  readonly dateFromKey?: string;
} {
  const idx = sessionOrSlotId.indexOf('::');
  if (idx === -1) return { slotId: sessionOrSlotId };
  return {
    slotId: sessionOrSlotId.slice(0, idx),
    dateFromKey: sessionOrSlotId.slice(idx + 2),
  };
}

/** Builds readable period + class label for mobile session tabs. */
export function formatSessionPeriodLabel(
  periodNumber: number,
  periodSpan: number,
  classCode: string
): string {
  const endPeriod = periodNumber + Math.max(1, periodSpan) - 1;
  const periodText =
    periodSpan > 1 ? `Periods ${periodNumber}-${endPeriod}` : `Period ${periodNumber}`;
  return `${periodText} · ${classCode}`;
}

/** Aggregates raw attendance rows into rounded per-subject and overall percentages. */
export function computeStudentAttendanceSummary(
  records: readonly {
    readonly courseCode: string;
    readonly courseTitle: string;
    readonly status: AttendanceStatus;
  }[],
  thresholdPercent: number = ATTENDANCE_RULES.lowAttendanceThresholdPercent
): StudentAttendanceSummaryDto {
  const grouped = new Map<string, { courseTitle: string; attended: number; total: number }>();

  let totalAttended = 0;
  let totalConducted = 0;

  for (const row of records) {
    const attended = isAttendedStatus(row.status) ? 1 : 0;
    totalConducted += 1;
    totalAttended += attended;

    const key = row.courseCode.trim() || row.courseTitle.trim();
    const current = grouped.get(key);
    if (current) {
      current.attended += attended;
      current.total += 1;
    } else {
      grouped.set(key, {
        courseTitle: row.courseTitle,
        attended,
        total: 1,
      });
    }
  }

  const subjects: SubjectAttendanceSummaryDto[] = [...grouped.entries()]
    .sort(([codeA], [codeB]) => codeA.localeCompare(codeB))
    .map(([courseCode, stats]) => ({
      courseCode,
      courseTitle: stats.courseTitle,
      attendedClasses: stats.attended,
      totalClasses: stats.total,
      percentage: stats.total > 0 ? Math.round((stats.attended / stats.total) * 100) : 0,
    }));

  return {
    overallPercentage: totalConducted > 0 ? Math.round((totalAttended / totalConducted) * 100) : 0,
    totalAttended,
    totalConducted,
    thresholdPercent,
    subjects,
  };
}

/** Ensures all submitted student IDs are unique and enrolled in the target class. */
export function assertValidClassAttendanceRecords(
  records: readonly { readonly studentId: string }[],
  enrolledStudentIds: ReadonlySet<string>
): void {
  const seen = new Set<string>();
  for (const rec of records) {
    if (seen.has(rec.studentId)) {
      throw new ValidationError('Duplicate studentId in attendance submission');
    }
    seen.add(rec.studentId);
    if (!enrolledStudentIds.has(rec.studentId)) {
      throw new ValidationError('All attendance records must belong to students in this class');
    }
  }
}

/** Resolves edit-window permission and determines audit action (`MARKED`, `UPDATED`, `HOD_CORRECTION`). */
export function resolveAttendanceSubmitAction(params: {
  readonly existingSession: { readonly id: string; readonly editableUntil: Date } | null;
  readonly isAssignedFaculty: boolean;
  readonly canCorrect: boolean;
  readonly now: Date;
}): { readonly action: AttendanceAuditAction; readonly withinWindow: boolean } {
  const withinWindow = params.existingSession
    ? isWithinAttendanceEditWindow(params.existingSession.editableUntil, params.now)
    : true;

  if (params.existingSession && !withinWindow && !params.canCorrect) {
    throw new ForbiddenError('The 24-hour edit window for this attendance session has expired');
  }

  const usedOverride = params.canCorrect && (!params.isAssignedFaculty || !withinWindow);
  if (usedOverride) {
    return { action: 'ATTENDANCE_HOD_CORRECTION', withinWindow };
  }
  return {
    action: params.existingSession ? 'ATTENDANCE_UPDATED' : 'ATTENDANCE_MARKED',
    withinWindow,
  };
}
