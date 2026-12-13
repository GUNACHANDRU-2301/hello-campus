import type { SubstitutionRecord } from './substitutions.types';

export const SUBSTITUTION_INCLUDE = {
  timetableSlot: {
    select: {
      dayOrder: true,
      periodNumber: true,
      periodSpan: true,
      courseTitle: true,
      room: true,
      timetable: {
        select: {
          classId: true,
          classSection: { select: { code: true, departmentId: true } },
        },
      },
    },
  },
  originalFaculty: {
    select: { initials: true, userId: true, user: { select: { fullName: true } } },
  },
  substituteFaculty: {
    select: { initials: true, userId: true, user: { select: { fullName: true } } },
  },
} as const;

export type RawSubstitutionRow = {
  id: string;
  timetableSlotId: string;
  date: Date;
  originalFacultyId: string;
  substituteFacultyId: string;
  reason: string | null;
  createdBy: string | null;
  status: 'ACTIVE' | 'CANCELLED';
  cancelledAt: Date | null;
  createdAt: Date;
  timetableSlot: {
    dayOrder: number;
    periodNumber: number;
    periodSpan: number;
    courseTitle: string;
    room: string;
    timetable: {
      classId: string;
      classSection: { code: string; departmentId: string };
    };
  };
  originalFaculty: { initials: string; userId: string; user: { fullName: string } };
  substituteFaculty: { initials: string; userId: string; user: { fullName: string } };
};

export function mapRawSubstitution(row: RawSubstitutionRow): SubstitutionRecord {
  return {
    id: row.id,
    timetableSlotId: row.timetableSlotId,
    date: row.date.toISOString().slice(0, 10),
    classId: row.timetableSlot.timetable.classId,
    classCode: row.timetableSlot.timetable.classSection.code,
    departmentId: row.timetableSlot.timetable.classSection.departmentId,
    dayOrder: row.timetableSlot.dayOrder,
    periodNumber: row.timetableSlot.periodNumber,
    periodSpan: row.timetableSlot.periodSpan,
    courseTitle: row.timetableSlot.courseTitle,
    room: row.timetableSlot.room,
    originalFacultyId: row.originalFacultyId,
    originalFacultyInitials: row.originalFaculty.initials,
    originalFacultyName: row.originalFaculty.user.fullName,
    substituteFacultyId: row.substituteFacultyId,
    substituteFacultyInitials: row.substituteFaculty.initials,
    substituteFacultyName: row.substituteFaculty.user.fullName,
    reason: row.reason,
    createdBy: row.createdBy,
    status: row.status,
    cancelledAtIso: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    createdAtIso: row.createdAt.toISOString(),
  };
}
