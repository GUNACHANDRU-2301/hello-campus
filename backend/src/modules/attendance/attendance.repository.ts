import type { AttendanceStatus, PrismaClient } from '@prisma/client';

import { mapAttendanceSlotRow, saveAttendanceSessionInTransaction } from './attendance.mutations';
import {
  findActiveSubstitutionForSlotOnDate,
  listActiveSubstitutionsForFacultyOnDate,
  listSubstitutePublishedSlotsForFacultyOnDate,
} from './attendance.substitutions';
import type {
  ActiveSlotSubstitutionRecord,
  AttendanceAuditAction,
  AttendanceAuditLogDto,
  LowAttendanceCandidate,
  SaveAttendanceTxInput,
  SlotWithContextRecord,
} from './attendance.types';
import { listLowAttendanceCandidates } from './attendance.lowAttendance.repository';

export interface AttendanceRepository {
  findStudentProfileByUserId(userId: string): Promise<{
    readonly id: string;
    readonly classId: string;
    readonly departmentId: string;
  } | null>;
  listStudentAttendanceRecords(studentId: string): Promise<
    readonly {
      readonly courseCode: string;
      readonly courseTitle: string;
      readonly status: AttendanceStatus;
    }[]
  >;
  findFacultyProfileByUserId(userId: string): Promise<{ readonly id: string } | null>;
  listFacultyPublishedSlots(facultyId: string): Promise<readonly SlotWithContextRecord[]>;
  listActiveSubstitutionsForFacultyOnDate?(
    facultyId: string,
    sessionDate: Date
  ): Promise<readonly ActiveSlotSubstitutionRecord[]>;
  listSubstitutePublishedSlotsForFacultyOnDate?(
    facultyId: string,
    sessionDate: Date
  ): Promise<readonly SlotWithContextRecord[]>;
  findActiveSubstitutionForSlotOnDate?(
    slotId: string,
    sessionDate: Date
  ): Promise<ActiveSlotSubstitutionRecord | null>;
  listLowAttendanceCandidates(scope: {
    readonly facultyId?: string;
    readonly departmentIds?: readonly string[];
  }): Promise<readonly LowAttendanceCandidate[]>;
  resolveCalendarDayForDate(
    calendarDate: Date,
    departmentId: string
  ): Promise<{ readonly dayOrder: number | null; readonly isHoliday: boolean } | null>;
  listSessionsForSlotsOnDate(
    slotIds: readonly string[],
    sessionDate: Date
  ): Promise<
    readonly {
      readonly id: string;
      readonly timetableSlotId: string;
      readonly editableUntil: Date;
    }[]
  >;
  findSlotWithContext(slotId: string): Promise<SlotWithContextRecord | null>;
  listClassStudents(classId: string): Promise<
    readonly {
      readonly studentId: string;
      readonly rollNumber: string;
      readonly fullName: string;
    }[]
  >;
  findSessionBySlotAndDate(
    slotId: string,
    sessionDate: Date
  ): Promise<{
    readonly id: string;
    readonly facultyId: string;
    readonly editableUntil: Date;
    readonly submittedAt: Date;
    readonly records: readonly { readonly studentId: string; readonly status: AttendanceStatus }[];
  } | null>;
  saveSessionInTransaction(input: SaveAttendanceTxInput): Promise<{
    readonly sessionId: string;
    readonly action?: AttendanceAuditAction;
    readonly submittedAtIso: string;
    readonly editableUntilIso: string;
    readonly recordCount: number;
  }>;
  findClassDepartment(
    classId: string
  ): Promise<{ readonly id: string; readonly departmentId: string } | null>;
  listClassAudits(classId: string): Promise<readonly AttendanceAuditLogDto[]>;
}

/** Prisma repository backing attendance sessions, bulk records, and audit logs. */
export function createAttendanceRepository(prisma: PrismaClient): AttendanceRepository {
  return {
    findStudentProfileByUserId(userId) {
      return prisma.studentProfile.findUnique({
        where: { userId },
        select: { id: true, classId: true, departmentId: true },
      });
    },

    async listStudentAttendanceRecords(studentId) {
      const rows = await prisma.attendanceRecord.findMany({
        where: { studentId },
        select: {
          status: true,
          session: { select: { courseCode: true, courseTitle: true } },
        },
        orderBy: [{ session: { sessionDate: 'asc' } }],
      });
      return rows.map((row) => ({
        courseCode: row.session.courseCode,
        courseTitle: row.session.courseTitle,
        status: row.status,
      }));
    },

    findFacultyProfileByUserId(userId) {
      return prisma.facultyProfile.findUnique({ where: { userId }, select: { id: true } });
    },

    async listFacultyPublishedSlots(facultyId) {
      const rows = await prisma.timetableSlot.findMany({
        where: {
          slotType: { not: 'FREE' },
          facultyLinks: { some: { facultyId } },
          timetable: { status: 'PUBLISHED' },
        },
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
        orderBy: [{ dayOrder: 'asc' }, { periodNumber: 'asc' }],
      });
      return rows.map(mapAttendanceSlotRow);
    },

    listLowAttendanceCandidates: (scope) => listLowAttendanceCandidates(prisma, scope),

    listActiveSubstitutionsForFacultyOnDate: (facultyId, sessionDate) =>
      listActiveSubstitutionsForFacultyOnDate(prisma, facultyId, sessionDate),

    listSubstitutePublishedSlotsForFacultyOnDate: (facultyId, sessionDate) =>
      listSubstitutePublishedSlotsForFacultyOnDate(prisma, facultyId, sessionDate),

    findActiveSubstitutionForSlotOnDate: (slotId, sessionDate) =>
      findActiveSubstitutionForSlotOnDate(prisma, slotId, sessionDate),

    async resolveCalendarDayForDate(calendarDate, departmentId) {
      const deptEntry = await prisma.academicCalendarDay.findUnique({
        where: { calendarDate_scopeKey: { calendarDate, scopeKey: departmentId } },
        select: { dayOrder: true, isHoliday: true },
      });
      if (deptEntry) return deptEntry;

      return prisma.academicCalendarDay.findUnique({
        where: { calendarDate_scopeKey: { calendarDate, scopeKey: 'CAMPUS' } },
        select: { dayOrder: true, isHoliday: true },
      });
    },

    listSessionsForSlotsOnDate(slotIds, sessionDate) {
      if (slotIds.length === 0) return Promise.resolve([]);
      return prisma.attendanceSession.findMany({
        where: { timetableSlotId: { in: [...slotIds] }, sessionDate },
        select: { id: true, timetableSlotId: true, editableUntil: true },
      });
    },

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
      return row ? mapAttendanceSlotRow(row) : null;
    },

    async listClassStudents(classId) {
      const rows = await prisma.studentProfile.findMany({
        where: { classId },
        select: {
          id: true,
          rollNumber: true,
          user: { select: { fullName: true } },
        },
        orderBy: { rollNumber: 'asc' },
      });
      return rows.map((row) => ({
        studentId: row.id,
        rollNumber: row.rollNumber,
        fullName: row.user.fullName,
      }));
    },

    findSessionBySlotAndDate(slotId, sessionDate) {
      return prisma.attendanceSession.findUnique({
        where: { timetableSlotId_sessionDate: { timetableSlotId: slotId, sessionDate } },
        select: {
          id: true,
          facultyId: true,
          editableUntil: true,
          submittedAt: true,
          records: { select: { studentId: true, status: true } },
        },
      });
    },

    saveSessionInTransaction(input) {
      return saveAttendanceSessionInTransaction(prisma, input);
    },

    findClassDepartment(classId) {
      return prisma.classSection.findUnique({
        where: { id: classId },
        select: { id: true, departmentId: true },
      });
    },

    async listClassAudits(classId) {
      const rows = await prisma.attendanceAuditLog.findMany({
        where: { classId },
        include: { actor: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map((row) => ({
        id: row.id,
        sessionId: row.sessionId,
        classId: row.classId,
        actorUserId: row.actorUserId,
        actorName: row.actor?.fullName ?? null,
        action: row.action,
        summary: row.summary,
        metadata: row.metadata,
        createdAt: row.createdAt.toISOString(),
      }));
    },
  };
}
