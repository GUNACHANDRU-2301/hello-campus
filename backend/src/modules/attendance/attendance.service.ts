import { ATTENDANCE_RULES } from '../../config/attendanceRules';
import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError';
import { assertDepartmentScope } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { PushOutboxService } from '../notifications/pushOutbox.service';
import {
  assertValidClassAttendanceRecords,
  computeEditWindowDeadline,
  computeStudentAttendanceSummary,
  resolveAttendanceSubmitAction,
  resolveSessionDateString,
  toDbAttendanceStatus,
  toUtcDate,
} from './attendance.helpers';
import { getLowAttendanceForActor } from './attendance.lowAttendance';
import { buildAttendanceRosterDto, buildTodaySessionsList } from './attendance.mappers';
import type { AttendanceRepository } from './attendance.repository';
import type { SubmitAttendanceInput } from './attendance.schema';
import { resolveSubstitutionAwareSlotAccess } from './attendance.substitutions';
import type {
  AttendanceAuditLogDto,
  AttendanceRosterDto,
  FacultyTodaySessionDto,
  LowAttendanceStudentDto,
  SlotWithContextRecord,
  StudentAttendanceSummaryDto,
  SubmitAttendanceResultDto,
} from './attendance.types';

export interface AttendanceService {
  getMyStudentSummary(actor: AuthenticatedUser): Promise<StudentAttendanceSummaryDto>;
  getLowAttendance(actor: AuthenticatedUser): Promise<readonly LowAttendanceStudentDto[]>;
  getTodaySessions(
    actor: AuthenticatedUser,
    dateStr?: string
  ): Promise<{
    readonly date: string;
    readonly dayOrder: number | null;
    readonly sessions: readonly FacultyTodaySessionDto[];
  }>;
  getSlotRoster(
    actor: AuthenticatedUser,
    slotId: string,
    dateStr?: string
  ): Promise<AttendanceRosterDto>;
  submitSlotAttendance(
    actor: AuthenticatedUser,
    slotId: string,
    input: SubmitAttendanceInput
  ): Promise<SubmitAttendanceResultDto>;
  listClassAudits(
    actor: AuthenticatedUser,
    classId: string
  ): Promise<readonly AttendanceAuditLogDto[]>;
}

/** Coordinates student summaries, faculty slot roll-call, 24h edit lock, and HOD overrides. */
export function createAttendanceService(
  repo: AttendanceRepository,
  pushOutbox?: Pick<PushOutboxService, 'triggerFlush'>
): AttendanceService {
  async function assertPublishedTeachingSlot(slotId: string): Promise<SlotWithContextRecord> {
    const slot = await repo.findSlotWithContext(slotId);
    if (!slot) throw new NotFoundError('Timetable slot not found');
    if (slot.timetableStatus !== 'PUBLISHED') {
      throw new ForbiddenError('Attendance can only be marked on published timetables');
    }
    if (slot.slotType === 'FREE') {
      throw new ValidationError('Attendance cannot be marked for a FREE period');
    }
    return slot;
  }

  return {
    async getMyStudentSummary(actor) {
      const student = await repo.findStudentProfileByUserId(actor.id);
      if (!student) throw new NotFoundError('Student enrollment not found');
      const records = await repo.listStudentAttendanceRecords(student.id);
      return computeStudentAttendanceSummary(
        records,
        ATTENDANCE_RULES.lowAttendanceThresholdPercent
      );
    },

    getLowAttendance: (actor) => getLowAttendanceForActor(repo, actor),

    async getTodaySessions(actor, rawDate) {
      const dateStr = resolveSessionDateString(rawDate);
      const sessionDate = toUtcDate(dateStr);
      const faculty = await repo.findFacultyProfileByUserId(actor.id);
      if (!faculty) {
        return { date: dateStr, dayOrder: null, sessions: [] };
      }

      const [ownSlots, subSlots, activeSubs] = await Promise.all([
        repo.listFacultyPublishedSlots(faculty.id),
        repo.listSubstitutePublishedSlotsForFacultyOnDate
          ? repo.listSubstitutePublishedSlotsForFacultyOnDate(faculty.id, sessionDate)
          : Promise.resolve([]),
        repo.listActiveSubstitutionsForFacultyOnDate
          ? repo.listActiveSubstitutionsForFacultyOnDate(faculty.id, sessionDate)
          : Promise.resolve([]),
      ]);
      const slotById = new Map(ownSlots.map((s) => [s.id, s]));
      for (const s of subSlots) {
        if (!slotById.has(s.id)) slotById.set(s.id, s);
      }
      const slots = [...slotById.values()];
      const activeSubBySlotId = new Map(activeSubs.map((s) => [s.timetableSlotId, s]));
      const uniqueDepts = [...new Set(slots.map((s) => s.departmentId))];
      const deptCalendar = new Map<
        string,
        { readonly dayOrder: number | null; readonly isHoliday: boolean } | null
      >();

      for (const deptId of uniqueDepts) {
        deptCalendar.set(deptId, await repo.resolveCalendarDayForDate(sessionDate, deptId));
      }

      const matchingSlots = slots.filter((slot) => {
        const cal = deptCalendar.get(slot.departmentId);
        return cal && !cal.isHoliday && cal.dayOrder === slot.dayOrder;
      });

      const existingSessions = await repo.listSessionsForSlotsOnDate(
        matchingSlots.map((s) => s.id),
        sessionDate
      );
      const bySlotId = new Map(existingSessions.map((row) => [row.timetableSlotId, row]));
      const now = new Date();

      return {
        date: dateStr,
        dayOrder: matchingSlots[0]?.dayOrder ?? null,
        sessions: buildTodaySessionsList({
          slots: matchingSlots,
          existingBySlotId: bySlotId,
          facultyId: faculty.id,
          activeSubBySlotId,
          dateStr,
          now,
        }),
      };
    },

    async getSlotRoster(actor, slotId, rawDate) {
      const slot = await assertPublishedTeachingSlot(slotId);
      const dateStr = resolveSessionDateString(rawDate);
      const sessionDate = toUtcDate(dateStr);
      const access = await resolveSubstitutionAwareSlotAccess(repo, actor, slot, sessionDate, 'read');

      const [students, existing] = await Promise.all([
        repo.listClassStudents(slot.classId),
        repo.findSessionBySlotAndDate(slot.id, sessionDate),
      ]);

      return buildAttendanceRosterDto({
        slot,
        dateStr,
        students,
        existing,
        canCorrect: access.canCorrect,
        substitute: access.substitute,
        substituted: access.substituted,
        substituteFacultyName: access.substituteFacultyName,
        originalFacultyName: access.originalFacultyName,
        now: new Date(),
      });
    },

    async submitSlotAttendance(actor, slotId, input) {
      const slot = await assertPublishedTeachingSlot(slotId);
      const dateStr = resolveSessionDateString(input.date);
      const sessionDate = toUtcDate(dateStr);
      const access = await resolveSubstitutionAwareSlotAccess(repo, actor, slot, sessionDate, 'write');

      const cal = await repo.resolveCalendarDayForDate(sessionDate, slot.departmentId);
      if (cal?.isHoliday) {
        throw new ValidationError('Attendance cannot be marked on a declared holiday');
      }

      const [classStudents, existing] = await Promise.all([
        repo.listClassStudents(slot.classId),
        repo.findSessionBySlotAndDate(slot.id, sessionDate),
      ]);

      const validStudentIds = new Set(classStudents.map((s) => s.studentId));
      assertValidClassAttendanceRecords(input.records, validStudentIds);
      const now = new Date();
      const { action, withinWindow } = resolveAttendanceSubmitAction({
        existingSession: existing,
        isAssignedFaculty: access.isAssignedFaculty,
        canCorrect: access.canCorrect,
        now,
      });
      if (action === 'ATTENDANCE_HOD_CORRECTION') {
        assertDepartmentScope(actor, slot.departmentId);
      }

      const effectiveCode = slot.courseCode.trim() || slot.courseTitle.trim().slice(0, 32);
      const saved = await repo.saveSessionInTransaction({
        actor,
        existingSessionId: existing?.id ?? null,
        slotId: slot.id,
        classId: slot.classId,
        facultyId: existing?.facultyId ?? access.facultyId,
        sessionDate,
        dayOrder: slot.dayOrder,
        periodNumber: slot.periodNumber,
        periodSpan: slot.periodSpan,
        courseCode: effectiveCode,
        courseTitle: slot.courseTitle,
        actorUserId: actor.id,
        submittedAt: now,
        editableUntil: existing?.editableUntil ?? computeEditWindowDeadline(now),
        action,
        summary: `${action} for ${effectiveCode} (${slot.classCode}) on ${dateStr}`,
        metadata: {
          date: dateStr,
          courseCode: effectiveCode,
          periodNumber: slot.periodNumber,
          recordCount: input.records.length,
          afterEditWindow: !withinWindow,
          reason: input.reason ?? null,
        },
        records: input.records.map((rec) => ({
          studentId: rec.studentId,
          status: toDbAttendanceStatus(rec.status),
        })),
      });
      pushOutbox?.triggerFlush();

      return {
        sessionId: saved.sessionId,
        slotId: slot.id,
        date: dateStr,
        action: saved.action ?? action,
        recordCount: saved.recordCount,
        submittedAtIso: saved.submittedAtIso,
        editableUntilIso: saved.editableUntilIso,
      };
    },
    async listClassAudits(actor, classId) {
      const cls = await repo.findClassDepartment(classId);
      if (!cls) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, cls.departmentId);
      return repo.listClassAudits(cls.id);
    },
  };
}
