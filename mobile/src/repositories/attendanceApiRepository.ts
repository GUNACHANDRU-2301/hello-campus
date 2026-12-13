import { apiRequest } from '../api/apiClient';
import type {
  AttendanceRepository,
  AttendanceStatus,
  FacultyAttendanceRosterRow,
  FacultyTodayAttendanceSession,
  LowAttendanceStudentItem,
  StudentAttendanceOverview,
} from './types';

interface BackendTodaySessionsResponse {
  readonly date: string;
  readonly dayOrder: number | null;
  readonly sessions: readonly {
    readonly slotId: string;
    readonly date: string;
    readonly courseCode: string;
    readonly courseTitle: string;
    readonly periodLabel: string;
    readonly isSubmitted: boolean;
    readonly isEditable: boolean;
    readonly editableUntilIso: string;
    readonly substitute?: boolean;
    readonly substituted?: boolean;
    readonly substituteFacultyName?: string;
    readonly originalFacultyName?: string;
  }[];
}

interface BackendSlotRosterResponse {
  readonly isSubmitted: boolean;
  readonly isEditable: boolean;
  readonly editableUntilIso: string;
  readonly substitute?: boolean;
  readonly substituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
  readonly rows: readonly FacultyAttendanceRosterRow[];
}

function parseSessionKey(sessionKey: string): {
  readonly slotId: string;
  readonly date?: string;
} {
  const idx = sessionKey.indexOf('::');
  if (idx === -1) return { slotId: sessionKey };
  return {
    slotId: sessionKey.slice(0, idx),
    date: sessionKey.slice(idx + 2),
  };
}

/** Live Attendance repository backed by Phase B4a endpoints. */
export const realAttendanceRepository: AttendanceRepository = {
  getStudentOverview(): Promise<StudentAttendanceOverview> {
    return apiRequest<StudentAttendanceOverview>('/api/v1/attendance/me/summary');
  },

  async getTodaySessions(): Promise<readonly FacultyTodayAttendanceSession[]> {
    const res = await apiRequest<BackendTodaySessionsResponse>('/api/v1/attendance/today-sessions');
    return res.sessions.map((item) => ({
      sessionId: `${item.slotId}::${item.date}`,
      slotId: item.slotId,
      courseCode: item.courseCode,
      courseTitle: item.courseTitle,
      periodLabel: item.periodLabel,
      date: item.date,
      isSubmitted: item.isSubmitted,
      isEditable: item.isEditable,
      editableUntilIso: item.editableUntilIso,
      ...(item.substitute !== undefined ? { substitute: item.substitute } : {}),
      ...(item.substituted !== undefined ? { substituted: item.substituted } : {}),
      ...(item.substituteFacultyName ? { substituteFacultyName: item.substituteFacultyName } : {}),
      ...(item.originalFacultyName ? { originalFacultyName: item.originalFacultyName } : {}),
    }));
  },

  async getLowAttendanceStudents(): Promise<readonly LowAttendanceStudentItem[]> {
    const res = await apiRequest<{ readonly students: readonly LowAttendanceStudentItem[] }>(
      '/api/v1/attendance/low-attendance'
    );
    return res.students;
  },

  async getSessionRoster(sessionId: string) {
    const { slotId, date } = parseSessionKey(sessionId);
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    const res = await apiRequest<BackendSlotRosterResponse>(
      `/api/v1/attendance/slots/${encodeURIComponent(slotId)}/roster${query}`
    );
    return {
      sessionId,
      editableUntilIso: res.editableUntilIso,
      isSubmitted: res.isSubmitted,
      isEditable: res.isEditable,
      ...(res.substitute !== undefined ? { substitute: res.substitute } : {}),
      ...(res.substituted !== undefined ? { substituted: res.substituted } : {}),
      ...(res.substituteFacultyName ? { substituteFacultyName: res.substituteFacultyName } : {}),
      ...(res.originalFacultyName ? { originalFacultyName: res.originalFacultyName } : {}),
      rows: res.rows,
    };
  },

  async submitSessionAttendance(
    sessionId: string,
    records: readonly { studentId: string; status: AttendanceStatus }[]
  ): Promise<void> {
    const { slotId, date } = parseSessionKey(sessionId);
    await apiRequest(`/api/v1/attendance/slots/${encodeURIComponent(slotId)}/submit`, {
      method: 'POST',
      body: {
        ...(date ? { date } : {}),
        records,
      },
    });
  },
};
