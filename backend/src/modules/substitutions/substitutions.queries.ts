import { type Prisma, type PrismaClient, SubstitutionStatus, TimetableStatus } from '@prisma/client';

import type {
  FacultyConflictWindow,
  SubstituteFacultyCandidate,
  SubstitutionSlotContext,
} from './substitutions.types';

export type SubstitutionDbClient = PrismaClient | Prisma.TransactionClient;

/** Loads timetable slot context including timetable status, class dept, and assigned faculty. */
export async function findSlotWithContextQuery(
  db: SubstitutionDbClient,
  slotId: string
): Promise<SubstitutionSlotContext | null> {
  const row = await db.timetableSlot.findUnique({
    where: { id: slotId },
    include: {
      timetable: {
        select: {
          status: true,
          classId: true,
          classSection: { select: { code: true, departmentId: true } },
        },
      },
      facultyLinks: { select: { facultyId: true } },
    },
  });
  if (!row) return null;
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
    courseTitle: row.courseTitle,
    room: row.room,
    facultyIds: row.facultyLinks.map((l) => l.facultyId),
  };
}

/** Loads substitute candidate profile details including active status. */
export async function findSubstituteCandidateQuery(
  db: SubstitutionDbClient,
  facultyId: string
): Promise<SubstituteFacultyCandidate | null> {
  const row = await db.facultyProfile.findUnique({
    where: { id: facultyId },
    select: {
      id: true,
      userId: true,
      initials: true,
      user: { select: { fullName: true, isActive: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    userId: row.userId,
    initials: row.initials,
    fullName: row.user.fullName,
    isActive: row.user.isActive,
  };
}

/** Resolves department-specific or campus-wide academic calendar day entry for a date. */
export async function resolveCalendarDayForDateQuery(
  db: SubstitutionDbClient,
  calendarDate: Date,
  departmentId: string
): Promise<{ readonly dayOrder: number | null; readonly isHoliday: boolean } | null> {
  const deptDay = await db.academicCalendarDay.findUnique({
    where: { calendarDate_scopeKey: { calendarDate, scopeKey: departmentId } },
    select: { dayOrder: true, isHoliday: true },
  });
  if (deptDay) return deptDay;
  return db.academicCalendarDay.findUnique({
    where: { calendarDate_scopeKey: { calendarDate, scopeKey: 'CAMPUS' } },
    select: { dayOrder: true, isHoliday: true },
  });
}

/** Returns true if an attendance session already exists for `(slotId, sessionDate)`. */
export async function hasAttendanceSessionForSlotOnDateQuery(
  db: SubstitutionDbClient,
  slotId: string,
  sessionDate: Date
): Promise<boolean> {
  const session = await db.attendanceSession.findUnique({
    where: { timetableSlotId_sessionDate: { timetableSlotId: slotId, sessionDate } },
    select: { id: true },
  });
  return session !== null;
}

/** Returns effective teaching conflict windows for a faculty member on a given day/date. */
export async function findFacultyConflictWindowsOnDateQuery(
  db: SubstitutionDbClient,
  facultyId: string,
  dayOrder: number,
  sessionDate: Date
): Promise<readonly FacultyConflictWindow[]> {
  const [publishedLinks, activeSubs] = await Promise.all([
    db.timetableSlotFaculty.findMany({
      where: {
        facultyId,
        slot: { dayOrder, timetable: { status: TimetableStatus.PUBLISHED } },
      },
      include: {
        faculty: { select: { initials: true } },
        slot: {
          include: { timetable: { include: { classSection: { select: { code: true } } } } },
        },
      },
    }),
    db.facultySubstitution.findMany({
      where: { date: sessionDate, status: SubstitutionStatus.ACTIVE },
      include: {
        substituteFaculty: { select: { initials: true } },
        timetableSlot: {
          include: { timetable: { include: { classSection: { select: { code: true } } } } },
        },
      },
    }),
  ]);

  const awaySlotIds = new Set(
    activeSubs.filter((s) => s.originalFacultyId === facultyId).map((s) => s.timetableSlotId)
  );
  const timetableWindows: FacultyConflictWindow[] = publishedLinks
    .filter((l) => !awaySlotIds.has(l.slotId))
    .map((l) => ({
      source: 'timetable',
      slotId: l.slotId,
      classCode: l.slot.timetable.classSection.code,
      dayOrder: l.slot.dayOrder,
      periodNumber: l.slot.periodNumber,
      periodSpan: l.slot.periodSpan,
      facultyInitials: l.faculty.initials,
    }));
  const subWindows: FacultyConflictWindow[] = activeSubs
    .filter((s) => s.substituteFacultyId === facultyId)
    .map((s) => ({
      source: 'substitution',
      slotId: s.timetableSlotId,
      classCode: s.timetableSlot.timetable.classSection.code,
      dayOrder: s.timetableSlot.dayOrder,
      periodNumber: s.timetableSlot.periodNumber,
      periodSpan: s.timetableSlot.periodSpan,
      facultyInitials: s.substituteFaculty.initials,
    }));
  return [...timetableWindows, ...subWindows];
}
