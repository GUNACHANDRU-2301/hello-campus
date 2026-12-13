import type { AttendanceStatus } from '@prisma/client';

import {
  computeEditWindowDeadline,
  formatSessionPeriodLabel,
  isWithinAttendanceEditWindow,
  toApiAttendanceStatus,
} from './attendance.helpers';
import type {
  ActiveSlotSubstitutionRecord,
  AttendanceRosterDto,
  FacultyTodaySessionDto,
  SlotWithContextRecord,
} from './attendance.types';

/** Maps a Prisma `TimetableSlot` query row into `SlotWithContextRecord`. */
export function mapAttendanceSlotRow(row: {
  id: string;
  timetableId: string;
  dayOrder: number;
  periodNumber: number;
  periodSpan: number;
  slotType: 'THEORY' | 'PRACTICAL' | 'PROJECT' | 'LIBRARY' | 'FREE';
  courseCode: string;
  courseTitle: string;
  room: string;
  timetable: {
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    classId: string;
    classSection: { code: string; departmentId: string };
  };
  facultyLinks: readonly { facultyId: string }[];
}): SlotWithContextRecord {
  return {
    id: row.id,
    timetableId: row.timetableId,
    timetableStatus: row.timetable.status,
    classId: row.timetable.classId,
    classCode: row.timetable.classSection.code,
    departmentId: row.timetable.classSection.departmentId,
    dayOrder: row.dayOrder,
    periodNumber: row.periodNumber,
    periodSpan: row.periodSpan,
    slotType: row.slotType,
    courseCode: row.courseCode,
    courseTitle: row.courseTitle,
    room: row.room,
    facultyIds: row.facultyLinks.map((link) => link.facultyId),
  };
}

/** Maps a faculty's today matching timetable slots + existing sessions into response DTOs. */
export function buildTodaySessionsList(params: {
  readonly slots: readonly SlotWithContextRecord[];
  readonly existingBySlotId: ReadonlyMap<
    string,
    { readonly id: string; readonly editableUntil: Date }
  >;
  readonly facultyId?: string;
  readonly activeSubBySlotId?: ReadonlyMap<string, ActiveSlotSubstitutionRecord>;
  readonly dateStr: string;
  readonly now: Date;
}): readonly FacultyTodaySessionDto[] {
  return params.slots.map((slot) => {
    const existing = params.existingBySlotId.get(slot.id);
    const sub = params.activeSubBySlotId?.get(slot.id);
    const isSub = Boolean(sub && params.facultyId && sub.substituteFacultyId === params.facultyId);
    const isSubstituted = Boolean(
      sub && params.facultyId && sub.originalFacultyId === params.facultyId && !isSub
    );
    const editableUntil = existing?.editableUntil ?? computeEditWindowDeadline(params.now);
    const withinWindow = existing
      ? isWithinAttendanceEditWindow(existing.editableUntil, params.now)
      : true;
    return {
      sessionId: existing?.id ?? `${slot.id}::${params.dateStr}`,
      slotId: slot.id,
      date: params.dateStr,
      classId: slot.classId,
      classCode: slot.classCode,
      dayOrder: slot.dayOrder,
      periodNumber: slot.periodNumber,
      periodSpan: slot.periodSpan,
      courseCode: slot.courseCode.trim() || slot.courseTitle.trim().slice(0, 32),
      courseTitle: slot.courseTitle,
      room: slot.room,
      periodLabel: formatSessionPeriodLabel(slot.periodNumber, slot.periodSpan, slot.classCode),
      isSubmitted: Boolean(existing),
      isEditable: isSubstituted ? false : withinWindow,
      editableUntilIso: editableUntil.toISOString(),
      substitute: isSub,
      substituted: isSubstituted,
      ...(sub ? { substituteFacultyName: sub.substituteFacultyName } : {}),
      ...(sub && isSub ? { originalFacultyName: sub.originalFacultyName } : {}),
    };
  });
}

/** Builds roster DTO merging existing saved records or default `'present'` statuses. */
export function buildAttendanceRosterDto(params: {
  readonly slot: SlotWithContextRecord;
  readonly dateStr: string;
  readonly students: readonly {
    readonly studentId: string;
    readonly rollNumber: string;
    readonly fullName: string;
  }[];
  readonly existing: {
    readonly id: string;
    readonly editableUntil: Date;
    readonly records: readonly { readonly studentId: string; readonly status: AttendanceStatus }[];
  } | null;
  readonly canCorrect: boolean;
  readonly substitute?: boolean;
  readonly substituted?: boolean;
  readonly substituteFacultyName?: string;
  readonly originalFacultyName?: string;
  readonly now: Date;
}): AttendanceRosterDto {
  const existingMap = new Map(
    (params.existing?.records ?? []).map((record) => [record.studentId, record.status])
  );
  const withinWindow = params.existing
    ? isWithinAttendanceEditWindow(params.existing.editableUntil, params.now)
    : true;
  const editableUntil = params.existing?.editableUntil ?? computeEditWindowDeadline(params.now);
  const isSubstitutedLocked = Boolean(params.substituted && !params.canCorrect);

  return {
    sessionId: params.existing?.id ?? `${params.slot.id}::${params.dateStr}`,
    slotId: params.slot.id,
    date: params.dateStr,
    classId: params.slot.classId,
    classCode: params.slot.classCode,
    courseCode: params.slot.courseCode.trim() || params.slot.courseTitle.trim().slice(0, 32),
    courseTitle: params.slot.courseTitle,
    isSubmitted: Boolean(params.existing),
    isEditable: isSubstitutedLocked ? false : withinWindow || params.canCorrect,
    editableUntilIso: editableUntil.toISOString(),
    substitute: Boolean(params.substitute),
    substituted: Boolean(params.substituted),
    ...(params.substituteFacultyName
      ? { substituteFacultyName: params.substituteFacultyName }
      : {}),
    ...(params.originalFacultyName ? { originalFacultyName: params.originalFacultyName } : {}),
    rows: params.students.map((student) => {
      const dbStatus = existingMap.get(student.studentId);
      return {
        studentId: student.studentId,
        rollNumber: student.rollNumber,
        fullName: student.fullName,
        status: dbStatus ? toApiAttendanceStatus(dbStatus) : 'present',
      };
    }),
  };
}
