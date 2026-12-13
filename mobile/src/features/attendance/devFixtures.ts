import { CAMPUS_RULES } from '../../config/campusRules';
import type {
  FacultyAttendanceRosterRow,
  StudentAttendanceOverview,
} from '../../repositories/types';

export const ATTENDANCE_DEV_SAMPLE_MARKER = 'ATTENDANCE_DEV_SAMPLE_MARKER';

export interface FacultyAttendanceSessionOption {
  readonly sessionId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly periodLabel: string;
  readonly isSubmitted?: boolean;
  readonly isEditable?: boolean;
  readonly substitute?: boolean;
  readonly substituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
}

export interface FacultyAttendanceSamplePayload {
  readonly sessions: readonly FacultyAttendanceSessionOption[];
  readonly editableUntilIso: string;
  readonly rostersBySession: Record<string, readonly FacultyAttendanceRosterRow[]>;
}

/**
 * Returns dev-only Student Attendance sample data ONLY when `__DEV__` is true.
 * Excluded from release bundles via guarded require.
 */
export function getDevStudentAttendanceSample(): StudentAttendanceOverview | null {
  if (!__DEV__) {
    return null;
  }

  return {
    overallPercentage: 73,
    totalAttended: 88,
    totalConducted: 120,
    subjects: [
      {
        courseCode: `${ATTENDANCE_DEV_SAMPLE_MARKER}_SUB101`,
        courseTitle: 'Subject A',
        attendedClasses: 22,
        totalClasses: 26,
        percentage: 85,
      },
      {
        courseCode: 'SUB102',
        courseTitle: 'Subject B',
        attendedClasses: 17,
        totalClasses: 24,
        percentage: 71,
      },
      {
        courseCode: 'SUB103',
        courseTitle: 'Subject C Lab',
        attendedClasses: 19,
        totalClasses: 24,
        percentage: 79,
      },
      {
        courseCode: 'SUB104',
        courseTitle: 'Subject D',
        attendedClasses: 16,
        totalClasses: 24,
        percentage: 67,
      },
      {
        courseCode: 'SUB105',
        courseTitle: 'Subject E Project',
        attendedClasses: 14,
        totalClasses: 22,
        percentage: 64,
      },
    ],
  };
}

/**
 * Returns dev-only Faculty roll-call sample data ONLY when `__DEV__` is true.
 * Excluded from release bundles via guarded require.
 */
export function getDevFacultyAttendanceSample(): FacultyAttendanceSamplePayload | null {
  if (!__DEV__) {
    return null;
  }

  const p1 = CAMPUS_RULES.periodTimes[0];
  const p4 = CAMPUS_RULES.periodTimes[3];
  const editableUntilIso = new Date(
    Date.now() + CAMPUS_RULES.attendanceEditWindowHours * 60 * 60 * 1000
  ).toISOString();

  const sessions: readonly FacultyAttendanceSessionOption[] = [
    {
      sessionId: `${ATTENDANCE_DEV_SAMPLE_MARKER}-s1`,
      courseCode: 'SUB101',
      courseTitle: 'Subject A',
      periodLabel: `P1 · ${p1?.startTime ?? '09:00'}–${p1?.endTime ?? '09:50'}`,
      isSubmitted: true,
      isEditable: true,
    },
    {
      sessionId: `${ATTENDANCE_DEV_SAMPLE_MARKER}-s2`,
      courseCode: 'SUB103',
      courseTitle: 'Subject C Lab',
      periodLabel: `P4 · ${p4?.startTime ?? '11:50'}–${p4?.endTime ?? '12:40'}`,
      isSubmitted: false,
      isEditable: true,
    },
  ];

  const baseRoster: readonly FacultyAttendanceRosterRow[] = [
    { studentId: 'stu-01', rollNumber: 'ROLL001', fullName: 'Student 1', status: 'present' },
    { studentId: 'stu-02', rollNumber: 'ROLL002', fullName: 'Student 2', status: 'absent' },
    { studentId: 'stu-03', rollNumber: 'ROLL003', fullName: 'Student 3', status: 'late' },
    { studentId: 'stu-04', rollNumber: 'ROLL004', fullName: 'Student 4', status: 'present' },
    { studentId: 'stu-05', rollNumber: 'ROLL005', fullName: 'Student 5', status: 'onDuty' },
    { studentId: 'stu-06', rollNumber: 'ROLL006', fullName: 'Student 6', status: 'present' },
  ];

  return {
    sessions,
    editableUntilIso,
    rostersBySession: {
      [sessions[0]!.sessionId]: baseRoster,
      [sessions[1]!.sessionId]: baseRoster.map((row, idx) => ({
        ...row,
        status: idx % 3 === 1 ? 'absent' : 'present',
      })),
    },
  };
}
