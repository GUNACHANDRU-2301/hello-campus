import { type PrismaClient, SubstitutionStatus, TimetableStatus } from '@prisma/client';

import {
  cancelSubstitutionTx,
  createSubstitutionTx,
  mapRawSubstitution,
  SUBSTITUTION_INCLUDE,
} from './substitutions.mutations';
import type {
  CreateSubstitutionTxInput,
  FacultyConflictWindow,
  SubstituteFacultyCandidate,
  SubstitutionRecord,
  SubstitutionSlotContext,
} from './substitutions.types';

export interface SubstitutionsRepository {
  findSlotWithContext(slotId: string): Promise<SubstitutionSlotContext | null>;
  findSubstituteCandidate(facultyId: string): Promise<SubstituteFacultyCandidate | null>;
  resolveCalendarDayForDate(
    calendarDate: Date,
    departmentId: string
  ): Promise<{ readonly dayOrder: number | null; readonly isHoliday: boolean } | null>;
  findSlotSubstitutionStatus(
    slotId: string,
    sessionDate: Date
  ): Promise<'ACTIVE' | 'CANCELLED' | null>;
  findFacultyConflictWindowsOnDate(
    facultyId: string,
    dayOrder: number,
    sessionDate: Date
  ): Promise<readonly FacultyConflictWindow[]>;
  listSubstitutions(filter: {
    readonly departmentIds?: readonly string[];
    readonly classId?: string;
    readonly date?: Date;
    readonly status?: 'ACTIVE' | 'CANCELLED';
  }): Promise<readonly SubstitutionRecord[]>;
  findSubstitutionById(substitutionId: string): Promise<SubstitutionRecord | null>;
  createInTransaction(input: CreateSubstitutionTxInput): Promise<SubstitutionRecord>;
  cancelInTransaction(opts: {
    readonly substitutionId: string;
    readonly classId: string;
    readonly classCode: string;
    readonly dateStr: string;
    readonly periodLabel: string;
    readonly courseTitle: string;
    readonly actorUserId: string;
    readonly cancelledAt: Date;
  }): Promise<SubstitutionRecord>;
}

/** Prisma repository for faculty substitutions, clash detection, and audit/notification writes. */
export function createSubstitutionsRepository(prisma: PrismaClient): SubstitutionsRepository {
  return {
    async findSlotWithContext(slotId) {
      const row = await prisma.timetableSlot.findUnique({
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
    },

    async findSubstituteCandidate(facultyId) {
      const row = await prisma.facultyProfile.findUnique({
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
    },

    async resolveCalendarDayForDate(calendarDate, departmentId) {
      const deptDay = await prisma.academicCalendarDay.findUnique({
        where: { calendarDate_scopeKey: { calendarDate, scopeKey: departmentId } },
        select: { dayOrder: true, isHoliday: true },
      });
      if (deptDay) return deptDay;
      return prisma.academicCalendarDay.findUnique({
        where: { calendarDate_scopeKey: { calendarDate, scopeKey: 'CAMPUS' } },
        select: { dayOrder: true, isHoliday: true },
      });
    },

    async findSlotSubstitutionStatus(slotId, sessionDate) {
      const row = await prisma.facultySubstitution.findUnique({
        where: { timetableSlotId_date: { timetableSlotId: slotId, date: sessionDate } },
        select: { status: true },
      });
      return row?.status ?? null;
    },

    async findFacultyConflictWindowsOnDate(facultyId, dayOrder, sessionDate) {
      const [publishedLinks, activeSubs] = await Promise.all([
        prisma.timetableSlotFaculty.findMany({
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
        prisma.facultySubstitution.findMany({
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
    },

    async listSubstitutions(filter) {
      const rows = await prisma.facultySubstitution.findMany({
        where: {
          ...(filter.classId ? { timetableSlot: { timetable: { classId: filter.classId } } } : {}),
          ...(filter.departmentIds
            ? {
                timetableSlot: {
                  timetable: { classSection: { departmentId: { in: [...filter.departmentIds] } } },
                },
              }
            : {}),
          ...(filter.date ? { date: filter.date } : {}),
          ...(filter.status ? { status: filter.status } : {}),
        },
        include: SUBSTITUTION_INCLUDE,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      });
      return rows.map(mapRawSubstitution);
    },

    async findSubstitutionById(substitutionId) {
      const row = await prisma.facultySubstitution.findUnique({
        where: { id: substitutionId },
        include: SUBSTITUTION_INCLUDE,
      });
      return row ? mapRawSubstitution(row) : null;
    },

    createInTransaction: (input) => createSubstitutionTx(prisma, input),
    cancelInTransaction: (opts) => cancelSubstitutionTx(prisma, opts),
  };
}
