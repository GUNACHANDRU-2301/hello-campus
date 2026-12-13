import { type Prisma, type PrismaClient, TimetableStatus } from '@prisma/client';

import {
  ANNOUNCEMENT_INCLUDE,
  createAnnouncementTx,
  mapRawAnnouncement,
  softDeleteAnnouncementTx,
  updateAnnouncementTx,
} from './announcements.mutations';
import type {
  AnnouncementRawRecord,
  CreateAnnouncementTxInput,
  UpdateAnnouncementTxInput,
} from './announcements.types';

export interface AnnouncementsVisibilityFilter {
  readonly viewerUserId: string;
  readonly isCampusAdmin: boolean;
  readonly isDepartmentAdmin: boolean;
  readonly hodDepartmentIds: readonly string[];
  readonly studentClassId: string | null;
  readonly studentDepartmentId: string | null;
  readonly facultyPublishedClassIds: readonly string[];
  readonly facultyDepartmentIds: readonly string[];
  readonly now: Date;
}

export interface AnnouncementsRepository {
  findStudentScope(
    userId: string
  ): Promise<{ readonly classId: string; readonly departmentId: string } | null>;
  findFacultyScope(userId: string): Promise<{
    readonly facultyId: string;
    readonly departmentIds: readonly string[];
    readonly publishedClassIds: readonly string[];
  } | null>;
  findClassDepartmentId(classId: string): Promise<string | null>;
  departmentExists(departmentId: string): Promise<boolean>;
  listVisibleAnnouncements(
    filter: AnnouncementsVisibilityFilter
  ): Promise<readonly AnnouncementRawRecord[]>;
  findAnnouncementById(
    announcementId: string,
    viewerUserId: string
  ): Promise<AnnouncementRawRecord | null>;
  markAnnouncementRead(announcementId: string, userId: string): Promise<void>;
  createInTransaction(input: CreateAnnouncementTxInput): Promise<AnnouncementRawRecord>;
  updateInTransaction(input: UpdateAnnouncementTxInput): Promise<AnnouncementRawRecord>;
  softDeleteInTransaction(opts: {
    readonly announcementId: string;
    readonly actorUserId: string;
    readonly deletedAt: Date;
  }): Promise<void>;
}

function buildVisibilityWhere(
  filter: AnnouncementsVisibilityFilter
): Prisma.AnnouncementWhereInput {
  if (filter.isCampusAdmin) {
    return { deletedAt: null };
  }
  const branches: Prisma.AnnouncementWhereInput[] = [{ audience: 'ALL' }];

  if (filter.isDepartmentAdmin && filter.hodDepartmentIds.length > 0) {
    branches.push(
      { audience: 'DEPARTMENT', targetDepartmentId: { in: [...filter.hodDepartmentIds] } },
      {
        audience: 'CLASS',
        OR: [
          { targetClass: { departmentId: { in: [...filter.hodDepartmentIds] } } },
          {
            targetClasses: {
              some: { classSection: { departmentId: { in: [...filter.hodDepartmentIds] } } },
            },
          },
        ],
      }
    );
  }
  if (filter.studentClassId && filter.studentDepartmentId) {
    branches.push(
      {
        audience: 'CLASS',
        OR: [
          { targetClassId: filter.studentClassId },
          { targetClasses: { some: { classId: filter.studentClassId } } },
        ],
      },
      { audience: 'DEPARTMENT', targetDepartmentId: filter.studentDepartmentId }
    );
  }
  if (filter.facultyDepartmentIds.length > 0) {
    branches.push({
      audience: 'DEPARTMENT',
      targetDepartmentId: { in: [...filter.facultyDepartmentIds] },
    });
  }
  if (filter.facultyPublishedClassIds.length > 0) {
    branches.push({
      audience: 'CLASS',
      OR: [
        { targetClassId: { in: [...filter.facultyPublishedClassIds] } },
        { targetClasses: { some: { classId: { in: [...filter.facultyPublishedClassIds] } } } },
      ],
    });
  }

  return {
    deletedAt: null,
    OR: [{ authorUserId: filter.viewerUserId }, { publishedAt: { lte: filter.now }, OR: branches }],
  };
}

/** Prisma repository backing announcement visibility queries, read receipts, and transactional writes. */
export function createAnnouncementsRepository(prisma: PrismaClient): AnnouncementsRepository {
  return {
    findStudentScope(userId) {
      return prisma.studentProfile.findUnique({
        where: { userId },
        select: { classId: true, departmentId: true },
      });
    },

    async findFacultyScope(userId) {
      const faculty = await prisma.facultyProfile.findUnique({
        where: { userId },
        select: {
          id: true,
          departments: { select: { departmentId: true } },
        },
      });
      if (!faculty) return null;

      const slots = await prisma.timetableSlot.findMany({
        where: {
          timetable: { status: TimetableStatus.PUBLISHED },
          facultyLinks: { some: { facultyId: faculty.id } },
        },
        select: { timetable: { select: { classId: true } } },
      });
      const classIds = [...new Set(slots.map((s) => s.timetable.classId))];

      return {
        facultyId: faculty.id,
        departmentIds: faculty.departments.map((d) => d.departmentId),
        publishedClassIds: classIds,
      };
    },

    async findClassDepartmentId(classId) {
      const row = await prisma.classSection.findUnique({
        where: { id: classId },
        select: { departmentId: true },
      });
      return row?.departmentId ?? null;
    },

    async departmentExists(departmentId) {
      const count = await prisma.department.count({ where: { id: departmentId } });
      return count > 0;
    },

    async listVisibleAnnouncements(filter) {
      const rows = await prisma.announcement.findMany({
        where: buildVisibilityWhere(filter),
        orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
        include: {
          ...ANNOUNCEMENT_INCLUDE,
          reads: { where: { userId: filter.viewerUserId }, select: { id: true } },
        },
      });
      return rows.map(mapRawAnnouncement);
    },

    async findAnnouncementById(announcementId, viewerUserId) {
      const row = await prisma.announcement.findUnique({
        where: { id: announcementId },
        include: {
          ...ANNOUNCEMENT_INCLUDE,
          reads: { where: { userId: viewerUserId }, select: { id: true } },
        },
      });
      return row ? mapRawAnnouncement(row) : null;
    },

    async markAnnouncementRead(announcementId, userId) {
      await prisma.announcementRead.upsert({
        where: { announcementId_userId: { announcementId, userId } },
        update: {},
        create: { announcementId, userId },
      });
    },

    createInTransaction: (input) => createAnnouncementTx(prisma, input),
    updateInTransaction: (input) => updateAnnouncementTx(prisma, input),
    softDeleteInTransaction: (opts) => softDeleteAnnouncementTx(prisma, opts),
  };
}
