import type { PrismaClient } from '@prisma/client';

import { mapRawSubstitution, SUBSTITUTION_INCLUDE } from './substitutions.mappers';
import { cancelSubstitutionTx, createSubstitutionTx } from './substitutions.mutations';
import {
  findFacultyConflictWindowsOnDateQuery,
  findSlotWithContextQuery,
  findSubstituteCandidateQuery,
  hasAttendanceSessionForSlotOnDateQuery,
  resolveCalendarDayForDateQuery,
} from './substitutions.queries';
import type {
  CancelSubstitutionTxInput,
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
  hasAttendanceSessionForSlotOnDate?(slotId: string, sessionDate: Date): Promise<boolean>;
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
  cancelInTransaction(opts: CancelSubstitutionTxInput): Promise<SubstitutionRecord>;
}

/** Prisma repository for faculty substitutions, clash detection, and audit/notification writes. */
export function createSubstitutionsRepository(prisma: PrismaClient): SubstitutionsRepository {
  return {
    findSlotWithContext: (slotId) => findSlotWithContextQuery(prisma, slotId),
    findSubstituteCandidate: (facultyId) => findSubstituteCandidateQuery(prisma, facultyId),
    resolveCalendarDayForDate: (calendarDate, departmentId) =>
      resolveCalendarDayForDateQuery(prisma, calendarDate, departmentId),
    hasAttendanceSessionForSlotOnDate: (slotId, sessionDate) =>
      hasAttendanceSessionForSlotOnDateQuery(prisma, slotId, sessionDate),

    async findSlotSubstitutionStatus(slotId, sessionDate) {
      const row = await prisma.facultySubstitution.findUnique({
        where: { timetableSlotId_date: { timetableSlotId: slotId, date: sessionDate } },
        select: { status: true },
      });
      return row?.status ?? null;
    },

    findFacultyConflictWindowsOnDate: (facultyId, dayOrder, sessionDate) =>
      findFacultyConflictWindowsOnDateQuery(prisma, facultyId, dayOrder, sessionDate),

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
