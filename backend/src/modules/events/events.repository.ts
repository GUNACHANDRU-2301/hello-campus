import { type Prisma, type PrismaClient, TimetableStatus } from '@prisma/client';

import {
  createEventTx,
  type CreateEventTxInput,
  EVENT_INCLUDE,
  mapRawEventRow,
  softDeleteEventTx,
  transitionEventStatusTx,
  type TransitionEventTxInput,
  updateEventTx,
  type UpdateEventTxInput,
} from './events.mutations';
import type { EventAuditEntryDto, EventRawRecord, EventVisibilityFilter } from './events.types';

export interface EventsRepository {
  listVisibleEvents(ctx: EventVisibilityFilter): Promise<readonly EventRawRecord[]>;
  findEventById(eventId: string): Promise<EventRawRecord | null>;
  listEventAudits(eventId: string): Promise<readonly EventAuditEntryDto[]>;
  createEvent(input: CreateEventTxInput): Promise<EventRawRecord>;
  updateEvent(input: UpdateEventTxInput): Promise<EventRawRecord>;
  transitionEventStatus(input: TransitionEventTxInput): Promise<EventRawRecord>;
  softDeleteEvent(eventId: string, actorUserId: string): Promise<void>;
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
}

function buildVisibilityWhereClause(ctx: EventVisibilityFilter): Prisma.CampusEventWhereInput {
  if (ctx.isCampusAdmin) {
    return { deletedAt: null };
  }

  const publishedBranches: Prisma.CampusEventWhereInput[] = [
    { visibility: 'COLLEGE' },
  ];

  const deptIds = [
    ...new Set([
      ...(ctx.studentDepartmentId ? [ctx.studentDepartmentId] : []),
      ...ctx.facultyDepartmentIds,
      ...(ctx.isDepartmentAdmin ? ctx.hodDepartmentIds : []),
    ]),
  ];
  if (deptIds.length > 0) {
    publishedBranches.push({ visibility: 'DEPARTMENT', targetDepartmentId: { in: deptIds } });
  }

  const classIds = [
    ...new Set([
      ...(ctx.studentClassId ? [ctx.studentClassId] : []),
      ...ctx.facultyPublishedClassIds,
    ]),
  ];
  if (classIds.length > 0) {
    publishedBranches.push({
      visibility: 'CLASS',
      targetClasses: { some: { classId: { in: classIds } } },
    });
  }
  if (ctx.isDepartmentAdmin && ctx.hodDepartmentIds.length > 0) {
    publishedBranches.push({
      visibility: 'CLASS',
      targetClasses: {
        some: { classSection: { departmentId: { in: [...ctx.hodDepartmentIds] } } },
      },
    });
  }

  const orBranches: Prisma.CampusEventWhereInput[] = [
    { createdByUserId: ctx.viewerUserId },
    {
      workflowStatus: { in: ['PUBLISHED', 'CANCELLED', 'POSTPONED'] },
      OR: publishedBranches,
    },
  ];

  if (ctx.isDepartmentAdmin && ctx.hodDepartmentIds.length > 0) {
    orBranches.push({
      workflowStatus: { in: ['DRAFT', 'PENDING_APPROVAL'] },
      OR: [
        { visibility: 'DEPARTMENT', targetDepartmentId: { in: [...ctx.hodDepartmentIds] } },
        {
          visibility: 'CLASS',
          targetClasses: {
            some: { classSection: { departmentId: { in: [...ctx.hodDepartmentIds] } } },
          },
        },
      ],
    });
  }

  return { deletedAt: null, OR: orBranches };
}

/** Prisma repository for scoped Campus Events, transactional workflow updates, and audit logs. */
export function createEventsRepository(prisma: PrismaClient): EventsRepository {
  return {
    async listVisibleEvents(ctx) {
      const rows = await prisma.campusEvent.findMany({
        where: buildVisibilityWhereClause(ctx),
        orderBy: [{ startsAt: 'asc' }, { createdAt: 'desc' }],
        include: EVENT_INCLUDE,
      });
      return rows.map(mapRawEventRow);
    },

    async findEventById(eventId) {
      const row = await prisma.campusEvent.findUnique({
        where: { id: eventId },
        include: EVENT_INCLUDE,
      });
      return row ? mapRawEventRow(row) : null;
    },

    async listEventAudits(eventId) {
      const rows = await prisma.eventAuditLog.findMany({
        where: { eventId },
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { fullName: true } } },
      });
      return rows.map((r) => ({
        id: r.id,
        action: r.action,
        summary: r.summary,
        actorUserId: r.actorUserId,
        actorName: r.actor?.fullName ?? null,
        metadata: r.metadata,
        createdAtIso: r.createdAt.toISOString(),
      }));
    },

    createEvent(input) {
      return createEventTx(prisma, input);
    },

    updateEvent(input) {
      return updateEventTx(prisma, input);
    },

    transitionEventStatus(input) {
      return transitionEventStatusTx(prisma, input);
    },

    softDeleteEvent(eventId, actorUserId) {
      return softDeleteEventTx(prisma, eventId, actorUserId);
    },

    findStudentScope(userId) {
      return prisma.studentProfile.findUnique({
        where: { userId },
        select: { classId: true, departmentId: true },
      });
    },

    async findFacultyScope(userId) {
      const faculty = await prisma.facultyProfile.findUnique({
        where: { userId },
        include: {
          departments: { select: { departmentId: true } },
          slotLinks: {
            where: { slot: { timetable: { status: TimetableStatus.PUBLISHED } } },
            select: { slot: { select: { timetable: { select: { classId: true } } } } },
          },
        },
      });
      if (!faculty) return null;
      return {
        facultyId: faculty.id,
        departmentIds: faculty.departments.map((d) => d.departmentId),
        publishedClassIds: [
          ...new Set(faculty.slotLinks.map((l) => l.slot.timetable.classId)),
        ],
      };
    },

    async findClassDepartmentId(classId) {
      const cls = await prisma.classSection.findUnique({
        where: { id: classId },
        select: { departmentId: true },
      });
      return cls?.departmentId ?? null;
    },

    async departmentExists(departmentId) {
      const count = await prisma.department.count({ where: { id: departmentId } });
      return count > 0;
    },
  };
}
