import type { AttendanceStatus } from '@prisma/client';

import type { AuthenticatedUser } from '../auth/auth.types';

export type ApiAttendanceStatus = 'present' | 'absent' | 'late' | 'onDuty';

export type AttendanceAuditAction =
  'ATTENDANCE_MARKED' | 'ATTENDANCE_UPDATED' | 'ATTENDANCE_HOD_CORRECTION';

export interface SubjectAttendanceSummaryDto {
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly attendedClasses: number;
  readonly totalClasses: number;
  readonly percentage: number;
}

export interface StudentAttendanceSummaryDto {
  readonly overallPercentage: number;
  readonly totalAttended: number;
  readonly totalConducted: number;
  readonly thresholdPercent: number;
  readonly subjects: readonly SubjectAttendanceSummaryDto[];
}

export interface LowAttendanceStudentDto {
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

export type LowAttendanceCandidate = Omit<
  LowAttendanceStudentDto,
  'attendancePercent' | 'thresholdPercent'
>;

export interface FacultyTodaySessionDto {
  readonly sessionId: string;
  readonly slotId: string;
  readonly date: string;
  readonly classId: string;
  readonly classCode: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly room: string;
  readonly periodLabel: string;
  readonly isSubmitted: boolean;
  readonly isEditable: boolean;
  readonly editableUntilIso: string;
  readonly substitute?: boolean;
  readonly substituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
}

export interface ActiveSlotSubstitutionRecord {
  readonly id: string;
  readonly timetableSlotId: string;
  readonly originalFacultyId: string;
  readonly originalFacultyName: string;
  readonly substituteFacultyId: string;
  readonly substituteFacultyName: string;
}

export interface AttendanceRosterRowDto {
  readonly studentId: string;
  readonly rollNumber: string;
  readonly fullName: string;
  readonly status: ApiAttendanceStatus;
}

export interface AttendanceRosterDto {
  readonly sessionId: string;
  readonly slotId: string;
  readonly date: string;
  readonly classId: string;
  readonly classCode: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly isSubmitted: boolean;
  readonly isEditable: boolean;
  readonly editableUntilIso: string;
  readonly substitute?: boolean;
  readonly substituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
  readonly rows: readonly AttendanceRosterRowDto[];
}

export interface SubmitAttendanceResultDto {
  readonly sessionId: string;
  readonly slotId: string;
  readonly date: string;
  readonly action: AttendanceAuditAction;
  readonly recordCount: number;
  readonly submittedAtIso: string;
  readonly editableUntilIso: string;
}

export interface AttendanceAuditLogDto {
  readonly id: string;
  readonly sessionId: string;
  readonly classId: string;
  readonly actorUserId: string | null;
  readonly actorName: string | null;
  readonly action: string;
  readonly summary: string;
  readonly metadata: unknown;
  readonly createdAt: string;
}

export interface SlotWithContextRecord {
  readonly id: string;
  readonly timetableId: string;
  readonly timetableStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  readonly classId: string;
  readonly classCode: string;
  readonly departmentId: string;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly slotType: 'THEORY' | 'PRACTICAL' | 'PROJECT' | 'LIBRARY' | 'FREE';
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly room: string;
  readonly facultyIds: readonly string[];
}

export interface SaveAttendanceTxInput {
  readonly actor?: AuthenticatedUser;
  readonly existingSessionId: string | null;
  readonly slotId: string;
  readonly classId: string;
  readonly facultyId: string;
  readonly sessionDate: Date;
  readonly dayOrder: number;
  readonly periodNumber: number;
  readonly periodSpan: number;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly actorUserId: string;
  readonly submittedAt: Date;
  readonly editableUntil: Date;
  readonly action: AttendanceAuditAction;
  readonly summary: string;
  readonly metadata: Record<string, string | number | boolean | null>;
  readonly records: readonly { readonly studentId: string; readonly status: AttendanceStatus }[];
}
