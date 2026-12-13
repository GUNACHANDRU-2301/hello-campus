import { CAMPUS_RULES } from '../../config/campusRules';
import type {
  AttendanceRepository,
  AttendanceStatus,
  FacultyAttendanceRosterRow,
  FacultyRepository,
} from '../../repositories/types';
import type { FacultyAttendanceSessionOption } from './devFixtures';

export interface LoadedFacultyAttendance {
  readonly sessions: readonly FacultyAttendanceSessionOption[];
  readonly activeSessionId: string;
  readonly editableUntilIso: string;
  readonly isSubmitted: boolean;
  readonly isEditable: boolean;
  readonly substitute?: boolean;
  readonly substituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
  readonly rows: readonly FacultyAttendanceRosterRow[];
}

/** Fetches live faculty session list (if available) and active session roster from repositories. */
export async function fetchLiveFacultyAttendance(params: {
  readonly attendanceRepository: AttendanceRepository;
  readonly facultyRepository?: FacultyRepository;
  readonly selectedSessionId: string | null;
  readonly initialSessionId: string;
}): Promise<LoadedFacultyAttendance> {
  const { attendanceRepository, facultyRepository, selectedSessionId, initialSessionId } = params;
  let sessions: readonly FacultyAttendanceSessionOption[] = [];
  let targetSessionId = selectedSessionId ?? initialSessionId;

  if (attendanceRepository.getTodaySessions) {
    const todaySessions = await attendanceRepository.getTodaySessions();
    sessions = todaySessions.map((item) => ({
      sessionId: item.sessionId,
      courseCode: item.courseCode,
      courseTitle: item.courseTitle,
      periodLabel: item.periodLabel,
      isSubmitted: item.isSubmitted ?? false,
      isEditable: item.isEditable ?? true,
      substitute: item.substitute,
      substituted: item.substituted,
      substituteFacultyName: item.substituteFacultyName,
      originalFacultyName: item.originalFacultyName,
    }));
    if (sessions.length === 0) {
      return {
        sessions: [],
        activeSessionId: '',
        editableUntilIso: '',
        isSubmitted: false,
        isEditable: false,
        rows: [],
      };
    }
    targetSessionId =
      selectedSessionId ??
      (sessions.some((session) => session.sessionId === initialSessionId)
        ? initialSessionId
        : sessions[0]!.sessionId);
  } else if (facultyRepository) {
    const schedule = await facultyRepository.getTodaySchedule();
    const maxPeriods = schedule.periodsPerDay ?? CAMPUS_RULES.periodsPerDay;
    sessions = schedule.classes.slice(0, maxPeriods).map((slot) => ({
      sessionId: slot.id,
      courseCode: (slot.courseCode?.trim() || slot.courseTitle.trim()).slice(0, 32),
      courseTitle: slot.subject ?? slot.courseTitle,
      periodLabel: `P${slot.periodNumber} · ${slot.startTime}–${slot.endTime}`,
      isSubmitted: false,
      isEditable: true,
    }));
    if (sessions.length === 0) {
      return {
        sessions: [],
        activeSessionId: '',
        editableUntilIso: '',
        isSubmitted: false,
        isEditable: false,
        rows: [],
      };
    }
    targetSessionId = selectedSessionId ?? sessions[0]!.sessionId;
  }

  const roster = await attendanceRepository.getSessionRoster(targetSessionId);
  if (sessions.length === 0) {
    sessions = [
      {
        sessionId: roster.sessionId,
        courseCode: 'SESSION',
        courseTitle: 'Current Teaching Session',
        periodLabel: `${CAMPUS_RULES.attendanceEditWindowHours}h edit window`,
        isSubmitted: false,
        isEditable: true,
      },
    ];
  }

  const matchedSession = sessions.find((session) => session.sessionId === targetSessionId);
  return {
    sessions,
    activeSessionId: roster.sessionId,
    editableUntilIso: roster.editableUntilIso,
    isSubmitted: roster.isSubmitted ?? matchedSession?.isSubmitted ?? false,
    isEditable: roster.isEditable ?? matchedSession?.isEditable ?? true,
    substitute: roster.substitute ?? matchedSession?.substitute ?? false,
    substituted: roster.substituted ?? matchedSession?.substituted ?? false,
    substituteFacultyName: roster.substituteFacultyName ?? matchedSession?.substituteFacultyName,
    originalFacultyName: roster.originalFacultyName ?? matchedSession?.originalFacultyName,
    rows: roster.rows,
  };
}

/** Builds the baseline status map from roster rows plus any post-submit committed overrides. */
export function buildBaselineStatusMap(
  rows: readonly FacultyAttendanceRosterRow[],
  committed?: Record<string, AttendanceStatus>
): Record<string, AttendanceStatus> {
  const result: Record<string, AttendanceStatus> = {};
  for (const row of rows) {
    result[row.studentId] = committed?.[row.studentId] ?? row.status;
  }
  return result;
}

/** Merges baseline statuses with local unsaved overrides. */
export function buildDraftStatusMap(
  rows: readonly FacultyAttendanceRosterRow[],
  baseline: Record<string, AttendanceStatus>,
  overrides?: Record<string, AttendanceStatus>
): Record<string, AttendanceStatus> {
  const result: Record<string, AttendanceStatus> = {};
  for (const row of rows) {
    result[row.studentId] = overrides?.[row.studentId] ?? baseline[row.studentId] ?? row.status;
  }
  return result;
}

/** True when any student row differs from the committed/baseline status. */
export function hasUnsavedAttendanceChanges(
  rows: readonly FacultyAttendanceRosterRow[],
  baseline: Record<string, AttendanceStatus>,
  draft: Record<string, AttendanceStatus>
): boolean {
  return rows.some((row) => draft[row.studentId] !== baseline[row.studentId]);
}

/** Counts students across all four attendance statuses. */
export function tallyAttendanceCounts(
  rows: readonly FacultyAttendanceRosterRow[],
  draft: Record<string, AttendanceStatus>
): Record<AttendanceStatus, number> {
  const tally: Record<AttendanceStatus, number> = {
    present: 0,
    absent: 0,
    late: 0,
    onDuty: 0,
  };
  for (const row of rows) {
    const status = draft[row.studentId] ?? row.status;
    tally[status] += 1;
  }
  return tally;
}
