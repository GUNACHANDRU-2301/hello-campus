import { type PrismaClient, TimetableStatus } from '@prisma/client';

import { NotFoundError } from '../../errors/AppError';
import { acquireSortedAdvisoryXactLocks, classLifecycleLockKey } from '../../lib/pgAdvisoryLock';
import type { ExistingPublishedFacultySlot } from './conflictDetector';
import {
  mapAuditLogRow,
  mapFacultyDerivedSlot,
  mapTimetableConfig,
  mapTimetableRow,
  mapVersionSummaryRow,
  timetableInclude,
} from './timetables.mappers';
import { publishTimetableTx, saveTimetableDraftTx } from './timetables.mutations';
import {
  type ClassDateSubstitutionRecord,
  type FacultyDateSubstitutionsBundle,
  listClassSubstitutionsOnDate,
  listFacultySubstitutionsOnDate,
} from './timetables.substitutions';
import type { SaveDraftInput, UpsertTimetableConfigInput } from './timetables.schema';
import type {
  FacultyDerivedSlot,
  TimetableAuditRecord,
  TimetableConfigRecord,
  TimetableRecord,
  TimetableVersionSummary,
} from './timetables.types';

export interface TimetablesRepository {
  findClassDepartment(
    classId: string
  ): Promise<{ readonly id: string; readonly departmentId: string; readonly code: string } | null>;
  findStudentClassId(userId: string): Promise<string | null>;
  findFacultyId(userId: string): Promise<string | null>;
  countExistingFaculty(facultyIds: readonly string[]): Promise<number>;
  facultyHasPublishedSlotInClass(facultyId: string, classId: string): Promise<boolean>;
  getConfig(classId: string): Promise<TimetableConfigRecord | null>;
  upsertConfig(
    classId: string,
    actorUserId: string,
    input: UpsertTimetableConfigInput
  ): Promise<TimetableConfigRecord>;
  getPublishedByClass(classId: string, academicTerm?: string): Promise<TimetableRecord | null>;
  getDraftByClass(classId: string, academicTerm?: string): Promise<TimetableRecord | null>;
  findTimetableById(
    timetableId: string
  ): Promise<{ readonly timetable: TimetableRecord; readonly departmentId: string } | null>;
  getPublishedForFaculty(facultyId: string): Promise<readonly FacultyDerivedSlot[]>;
  findOtherPublishedFacultySlots(
    excludeClassId: string,
    facultyIds: readonly string[]
  ): Promise<readonly ExistingPublishedFacultySlot[]>;
  saveDraft(classId: string, actorUserId: string, input: SaveDraftInput): Promise<TimetableRecord>;
  publishTimetable(timetableId: string, actorUserId: string): Promise<TimetableRecord>;
  listAuditLogs(classId: string): Promise<readonly TimetableAuditRecord[]>;
  listClassVersions(classId: string): Promise<readonly TimetableVersionSummary[]>;
  listClassSubstitutionsOnDate?(classId: string, d: Date): Promise<readonly ClassDateSubstitutionRecord[]>;
  listFacultySubstitutionsOnDate?(facultyId: string, d: Date): Promise<FacultyDateSubstitutionsBundle>;
}

/** Prisma repository for class TimetableConfig, manual DRAFT/PUBLISHED versions, faculty derivation, and audits. */
export function createTimetablesRepository(prisma: PrismaClient): TimetablesRepository {
  return {
    findClassDepartment: (classId) =>
      prisma.classSection.findUnique({ where: { id: classId }, select: { id: true, departmentId: true, code: true } }),
    async findStudentClassId(userId) {
      const row = await prisma.studentProfile.findUnique({ where: { userId }, select: { classId: true } });
      return row?.classId ?? null;
    },
    async findFacultyId(userId) {
      const row = await prisma.facultyProfile.findUnique({ where: { userId }, select: { id: true } });
      return row?.id ?? null;
    },
    countExistingFaculty: (facultyIds) => prisma.facultyProfile.count({ where: { id: { in: [...facultyIds] } } }),
    listClassSubstitutionsOnDate: (classId, d) => listClassSubstitutionsOnDate(prisma, classId, d),
    listFacultySubstitutionsOnDate: (facultyId, d) => listFacultySubstitutionsOnDate(prisma, facultyId, d),

    async facultyHasPublishedSlotInClass(facultyId, classId) {
      const count = await prisma.timetableSlot.count({
        where: {
          timetable: { classId, status: TimetableStatus.PUBLISHED },
          facultyLinks: { some: { facultyId } },
        },
      });
      return count > 0;
    },

    async getConfig(classId) {
      const row = await prisma.timetableConfig.findUnique({ where: { classId } });
      return row ? mapTimetableConfig(row) : null;
    },

    async upsertConfig(classId, actorUserId, input) {
      const saved = await prisma.$transaction(async (tx) => {
        await acquireSortedAdvisoryXactLocks(tx, [classLifecycleLockKey(classId)]);
        const cls = await tx.classSection.findUnique({
          where: { id: classId },
          select: { id: true },
        });
        if (!cls) throw new NotFoundError('Class not found');
        const cfg = await tx.timetableConfig.upsert({
          where: { classId },
          update: {
            dayOrderCycleLength: input.dayOrderCycleLength,
            periodsPerDay: input.periodsPerDay,
            periodsJson: input.periods,
            breaksJson: input.breaks,
          },
          create: {
            classId,
            dayOrderCycleLength: input.dayOrderCycleLength,
            periodsPerDay: input.periodsPerDay,
            periodsJson: input.periods,
            breaksJson: input.breaks,
          },
        });
        await tx.timetableAuditLog.create({
          data: {
            classId,
            actorUserId,
            action: 'TIMETABLE_CONFIG_UPDATED',
            summary: `Updated periods (${input.periodsPerDay}) & cycle (${input.dayOrderCycleLength})`,
          },
        });
        return cfg;
      });
      return mapTimetableConfig(saved);
    },

    async getPublishedByClass(classId, academicTerm) {
      const row = await prisma.timetable.findFirst({
        where: {
          classId,
          status: TimetableStatus.PUBLISHED,
          ...(academicTerm ? { academicTerm } : {}),
        },
        orderBy: { version: 'desc' },
        include: timetableInclude,
      });
      return row ? mapTimetableRow(row) : null;
    },

    async getDraftByClass(classId, academicTerm) {
      const row = await prisma.timetable.findFirst({
        where: {
          classId,
          status: TimetableStatus.DRAFT,
          ...(academicTerm ? { academicTerm } : {}),
        },
        orderBy: { version: 'desc' },
        include: timetableInclude,
      });
      return row ? mapTimetableRow(row) : null;
    },

    async findTimetableById(timetableId) {
      const row = await prisma.timetable.findUnique({
        where: { id: timetableId },
        include: { ...timetableInclude, classSection: { select: { departmentId: true } } },
      });
      if (!row) return null;
      return { timetable: mapTimetableRow(row), departmentId: row.classSection.departmentId };
    },

    async getPublishedForFaculty(facultyId) {
      const rows = await prisma.timetableSlot.findMany({
        where: {
          timetable: { status: TimetableStatus.PUBLISHED },
          facultyLinks: { some: { facultyId } },
        },
        orderBy: [{ dayOrder: 'asc' }, { periodNumber: 'asc' }],
        include: {
          timetable: {
            select: {
              classSection: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  department: { select: { code: true } },
                  timetableConfig: { select: { periodsJson: true } },
                },
              },
            },
          },
        },
      });
      return rows.map(mapFacultyDerivedSlot);
    },

    async findOtherPublishedFacultySlots(excludeClassId, facultyIds) {
      if (facultyIds.length === 0) return [];
      const links = await prisma.timetableSlotFaculty.findMany({
        where: {
          facultyId: { in: [...facultyIds] },
          slot: {
            timetable: { status: TimetableStatus.PUBLISHED, classId: { not: excludeClassId } },
          },
        },
        include: {
          faculty: { select: { initials: true } },
          slot: {
            include: {
              timetable: { include: { classSection: { select: { id: true, code: true } } } },
            },
          },
        },
      });
      return links.map((l) => ({
        classId: l.slot.timetable.classSection.id,
        classCode: l.slot.timetable.classSection.code,
        dayOrder: l.slot.dayOrder,
        periodNumber: l.slot.periodNumber,
        periodSpan: l.slot.periodSpan,
        facultyId: l.facultyId,
        facultyInitials: l.faculty.initials,
      }));
    },

    saveDraft: (classId, actorUserId, input) =>
      saveTimetableDraftTx(prisma, classId, actorUserId, input),

    publishTimetable: (timetableId, actorUserId) =>
      publishTimetableTx(prisma, timetableId, actorUserId),

    async listAuditLogs(classId) {
      const rows = await prisma.timetableAuditLog.findMany({
        where: { classId },
        include: { actor: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapAuditLogRow);
    },

    async listClassVersions(classId) {
      const rows = await prisma.timetable.findMany({
        where: { classId },
        orderBy: [{ updatedAt: 'desc' }, { version: 'desc' }],
        select: {
          id: true,
          classId: true,
          academicTerm: true,
          version: true,
          status: true,
          publishedAt: true,
          createdAt: true,
        },
      });
      return rows.map(mapVersionSummaryRow);
    },
  };
}
