export type AttendanceStatus = 'present' | 'absent' | 'late' | 'onDuty';

export interface FacultyTodayAttendanceSession {
  readonly sessionId: string;
  readonly slotId?: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly periodLabel: string;
  readonly isSubmitted?: boolean;
  readonly isEditable?: boolean;
  readonly editableUntilIso?: string;
  readonly date?: string;
  readonly substitute?: boolean;
  readonly substituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
}

export interface LowAttendanceStudentItem {
  readonly studentId: string;
  readonly rollNumber: string;
  readonly fullName: string;
  readonly classId: string;
  readonly classCode: string;
  readonly subjectTitle: string;
  readonly attendedCount: number;
  readonly totalCount: number;
  readonly attendancePercent: number;
  readonly thresholdPercent: number;
}

export interface FacultyAttendanceRosterRow {
  readonly studentId: string;
  readonly rollNumber: string;
  readonly fullName: string;
  readonly status: AttendanceStatus;
}
