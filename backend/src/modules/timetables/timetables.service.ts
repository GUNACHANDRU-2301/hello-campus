import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors/AppError';
import {
  assertDepartmentScope,
  getHodDepartmentIds,
  isCampusAdmin,
} from '../../middleware/scopeHelpers';
import { toUtcDate } from '../attendance/attendance.helpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { PushOutboxService } from '../notifications/pushOutbox.service';
import { detectFacultyConflicts, validateDraftSlotsAgainstConfig } from './conflictDetector';
import type { TimetablesRepository } from './timetables.repository';
import type { SaveDraftInput, UpsertTimetableConfigInput } from './timetables.schema';
import {
  applyFacultySubstitutionsToSlots,
  applyStudentSubstitutionsToTimetable,
} from './timetables.substitutions';
import type {
  FacultyDerivedSlot,
  TimetableAuditRecord,
  TimetableConfigRecord,
  TimetableRecord,
  TimetableVersionSummary,
} from './timetables.types';

export interface TimetablesService {
  getMyTimetable(
    actor: AuthenticatedUser,
    dateStr?: string
  ): Promise<{
    readonly mode: 'student' | 'faculty';
    readonly date?: string;
    readonly classId?: string;
    readonly config?: TimetableConfigRecord | null;
    readonly timetable?: TimetableRecord | null;
    readonly facultySlots?: readonly FacultyDerivedSlot[];
  }>;
  getPublishedForClass(
    actor: AuthenticatedUser,
    classId: string,
    academicTerm?: string
  ): Promise<{
    readonly config: TimetableConfigRecord | null;
    readonly timetable: TimetableRecord | null;
  }>;
  getConfigForClass(actor: AuthenticatedUser, classId: string): Promise<TimetableConfigRecord>;
  upsertConfig(
    actor: AuthenticatedUser,
    classId: string,
    input: UpsertTimetableConfigInput
  ): Promise<TimetableConfigRecord>;
  getDraftForClass(
    actor: AuthenticatedUser,
    classId: string,
    academicTerm?: string
  ): Promise<TimetableRecord | null>;
  saveDraft(
    actor: AuthenticatedUser,
    classId: string,
    input: SaveDraftInput
  ): Promise<TimetableRecord>;
  publish(actor: AuthenticatedUser, timetableId: string): Promise<TimetableRecord>;
  listAuditLogs(
    actor: AuthenticatedUser,
    classId: string
  ): Promise<readonly TimetableAuditRecord[]>;
  listClassVersions(
    actor: AuthenticatedUser,
    classId: string
  ): Promise<readonly TimetableVersionSummary[]>;
}

/** Coordinates HOD manual draft/publish, span conflict checks, and published-only student/faculty views. */
export function createTimetablesService(
  repo: TimetablesRepository,
  pushOutbox?: Pick<PushOutboxService, 'triggerFlush'>
): TimetablesService {
  function assertHodWriteScope(actor: AuthenticatedUser, departmentId: string): void {
    if (!actor.roles.includes('DEPARTMENT_ADMIN')) {
      throw new ForbiddenError('Only the department HOD can edit or publish timetables');
    }
    if (!getHodDepartmentIds(actor).includes(departmentId)) {
      throw new ForbiddenError('Access is restricted to your own department');
    }
  }

  async function assertClassReadScope(actor: AuthenticatedUser, classId: string) {
    const cls = await repo.findClassDepartment(classId);
    if (!cls) throw new NotFoundError('Class not found');
    if (isCampusAdmin(actor) || actor.roles.includes('DEPARTMENT_ADMIN')) {
      assertDepartmentScope(actor, cls.departmentId);
      return cls;
    }
    if (actor.roles.includes('STUDENT')) {
      const ownClassId = await repo.findStudentClassId(actor.id);
      if (ownClassId !== classId) {
        throw new ForbiddenError('Students can only view their own class timetable');
      }
      return cls;
    }
    if (actor.roles.includes('FACULTY')) {
      const facId = await repo.findFacultyId(actor.id);
      if (!facId || !(await repo.facultyHasPublishedSlotInClass(facId, classId))) {
        throw new ForbiddenError(
          'Faculty may only inspect classes where they teach published slots'
        );
      }
      return cls;
    }
    throw new ForbiddenError('Insufficient timetable read privileges');
  }

  return {
    async getMyTimetable(actor, rawDate) {
      const dateStr = rawDate ?? new Date().toISOString().slice(0, 10);
      const sessionDate = toUtcDate(dateStr);
      if (actor.roles.includes('STUDENT')) {
        const classId = await repo.findStudentClassId(actor.id);
        if (!classId) throw new NotFoundError('Student class enrollment not found');
        const [config, baseTimetable, subs] = await Promise.all([
          repo.getConfig(classId),
          repo.getPublishedByClass(classId),
          repo.listClassSubstitutionsOnDate
            ? repo.listClassSubstitutionsOnDate(classId, sessionDate)
            : Promise.resolve([]),
        ]);
        const timetable = applyStudentSubstitutionsToTimetable(baseTimetable, subs);
        return { mode: 'student', date: dateStr, classId, config, timetable };
      }
      if (actor.roles.includes('FACULTY')) {
        const facultyId = await repo.findFacultyId(actor.id);
        if (!facultyId) throw new NotFoundError('Faculty profile not found');
        const [baseSlots, subBundle] = await Promise.all([
          repo.getPublishedForFaculty(facultyId),
          repo.listFacultySubstitutionsOnDate
            ? repo.listFacultySubstitutionsOnDate(facultyId, sessionDate)
            : Promise.resolve({ substitutedOutBySlotId: new Map(), coveringSlots: [] }),
        ]);
        const facultySlots = applyFacultySubstitutionsToSlots(baseSlots, subBundle);
        const firstClassId = facultySlots[0]?.classId;
        const config = firstClassId ? await repo.getConfig(firstClassId) : null;
        return { mode: 'faculty', date: dateStr, config, facultySlots };
      }
      throw new ForbiddenError('Personal timetable view is for student and faculty roles');
    },

    async getPublishedForClass(actor, classId, academicTerm) {
      await assertClassReadScope(actor, classId);
      const [config, timetable] = await Promise.all([
        repo.getConfig(classId),
        repo.getPublishedByClass(classId, academicTerm),
      ]);
      return { config, timetable };
    },

    async getConfigForClass(actor, classId) {
      await assertClassReadScope(actor, classId);
      const cfg = await repo.getConfig(classId);
      if (!cfg) throw new NotFoundError('TimetableConfig has not been configured for this class');
      return cfg;
    },

    async upsertConfig(actor, classId, input) {
      const cls = await repo.findClassDepartment(classId);
      if (!cls) throw new NotFoundError('Class not found');
      assertHodWriteScope(actor, cls.departmentId);
      return repo.upsertConfig(classId, actor.id, input);
    },

    async getDraftForClass(actor, classId, academicTerm) {
      const cls = await repo.findClassDepartment(classId);
      if (!cls) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, cls.departmentId);
      return repo.getDraftByClass(classId, academicTerm);
    },

    async saveDraft(actor, classId, input) {
      const cls = await repo.findClassDepartment(classId);
      if (!cls) throw new NotFoundError('Class not found');
      assertHodWriteScope(actor, cls.departmentId);

      const cfg = await repo.getConfig(classId);
      if (!cfg) {
        throw new ValidationError('Configure class TimetableConfig before saving timetable slots');
      }
      validateDraftSlotsAgainstConfig(input.slots, cfg);

      const allFacultyIds = [...new Set(input.slots.flatMap((s) => s.facultyIds))];
      if (allFacultyIds.length > 0) {
        const count = await repo.countExistingFaculty(allFacultyIds);
        if (count !== allFacultyIds.length) {
          throw new NotFoundError('One or more referenced facultyIds do not exist');
        }
        const otherPublished = await repo.findOtherPublishedFacultySlots(classId, allFacultyIds);
        detectFacultyConflicts(input.slots, otherPublished);
      }

      return repo.saveDraft(classId, actor.id, input);
    },

    async publish(actor, timetableId) {
      const found = await repo.findTimetableById(timetableId);
      if (!found) throw new NotFoundError('Timetable not found');
      assertHodWriteScope(actor, found.departmentId);

      if (found.timetable.status !== 'DRAFT') {
        throw new ConflictError('Only DRAFT timetables can be published');
      }

      const cfg = await repo.getConfig(found.timetable.classId);
      if (!cfg) {
        throw new ValidationError('Configure class TimetableConfig before publishing timetable');
      }

      const candidateSlots = found.timetable.slots.map((s) => ({
        dayOrder: s.dayOrder,
        periodNumber: s.periodNumber,
        periodSpan: s.periodSpan,
        slotType: s.slotType,
        courseTitle: s.courseTitle,
        room: s.room,
        batchOrSection: s.batchOrSection,
        facultyIds: s.faculty.map((f) => f.facultyId),
      }));
      validateDraftSlotsAgainstConfig(candidateSlots, cfg);

      const allFacultyIds = [...new Set(candidateSlots.flatMap((s) => s.facultyIds))];
      if (allFacultyIds.length > 0) {
        const otherPublished = await repo.findOtherPublishedFacultySlots(
          found.timetable.classId,
          allFacultyIds
        );
        detectFacultyConflicts(candidateSlots, otherPublished);
      }

      const published = await repo.publishTimetable(timetableId, actor.id);
      pushOutbox?.triggerFlush();
      return published;
    },

    async listAuditLogs(actor, classId) {
      const cls = await repo.findClassDepartment(classId);
      if (!cls) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, cls.departmentId);
      return repo.listAuditLogs(classId);
    },

    async listClassVersions(actor, classId) {
      const cls = await repo.findClassDepartment(classId);
      if (!cls) throw new NotFoundError('Class not found');
      assertDepartmentScope(actor, cls.departmentId);
      return repo.listClassVersions(classId);
    },
  };
}
