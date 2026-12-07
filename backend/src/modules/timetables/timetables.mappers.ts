import type { Prisma, TimetableStatus } from '@prisma/client';

import type {
  FacultyDerivedSlot,
  SlotTypeValue,
  TimetableAuditRecord,
  TimetableBreakItem,
  TimetableConfigRecord,
  TimetablePeriodItem,
  TimetableRecord,
  TimetableVersionSummary,
} from './timetables.types';

export const timetableInclude = {
  slots: {
    orderBy: [{ dayOrder: 'asc' }, { periodNumber: 'asc' }],
    include: {
      facultyLinks: {
        include: {
          faculty: {
            select: {
              id: true,
              initials: true,
              user: { select: { fullName: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.TimetableInclude;

export type DbTimetableRow = Prisma.TimetableGetPayload<{ include: typeof timetableInclude }>;

export function mapTimetableConfig(row: {
  id: string;
  classId: string;
  dayOrderCycleLength: number;
  periodsPerDay: number;
  periodsJson: Prisma.JsonValue;
  breaksJson: Prisma.JsonValue;
}): TimetableConfigRecord {
  return {
    id: row.id,
    classId: row.classId,
    dayOrderCycleLength: row.dayOrderCycleLength,
    periodsPerDay: row.periodsPerDay,
    periods: row.periodsJson as unknown as readonly TimetablePeriodItem[],
    breaks: row.breaksJson as unknown as readonly TimetableBreakItem[],
  };
}

export function mapTimetableRow(row: DbTimetableRow): TimetableRecord {
  return {
    id: row.id,
    classId: row.classId,
    academicTerm: row.academicTerm,
    version: row.version,
    status: row.status,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    slots: row.slots.map((slot) => ({
      id: slot.id,
      dayOrder: slot.dayOrder,
      periodNumber: slot.periodNumber,
      periodSpan: slot.periodSpan,
      slotType: slot.slotType,
      courseCode: slot.courseCode,
      courseTitle: slot.courseTitle,
      room: slot.room,
      batchOrSection: slot.batchOrSection,
      faculty: slot.facultyLinks.map((link) => ({
        facultyId: link.faculty.id,
        initials: link.faculty.initials,
        fullName: link.faculty.user.fullName,
      })),
    })),
  };
}

export function resolveSlotClockRange(
  periods: readonly TimetablePeriodItem[],
  startPeriod: number,
  span: number
): { readonly startTime: string | null; readonly endTime: string | null } {
  const first = periods.find((p) => p.periodNumber === startPeriod);
  const last = periods.find((p) => p.periodNumber === startPeriod + span - 1);
  return { startTime: first?.startTime ?? null, endTime: last?.endTime ?? null };
}

export function mapFacultyDerivedSlot(row: {
  id: string;
  dayOrder: number;
  periodNumber: number;
  periodSpan: number;
  slotType: SlotTypeValue;
  courseCode: string;
  courseTitle: string;
  room: string;
  batchOrSection: string | null;
  timetable: {
    classSection: {
      id: string;
      code: string;
      name: string;
      department: { code: string };
      timetableConfig: { periodsJson: Prisma.JsonValue } | null;
    };
  };
}): FacultyDerivedSlot {
  const periods = (row.timetable.classSection.timetableConfig?.periodsJson ??
    []) as unknown as readonly TimetablePeriodItem[];
  const clock = resolveSlotClockRange(periods, row.periodNumber, row.periodSpan);

  return {
    slotId: row.id,
    classId: row.timetable.classSection.id,
    classCode: row.timetable.classSection.code,
    className: row.timetable.classSection.name,
    departmentCode: row.timetable.classSection.department.code,
    dayOrder: row.dayOrder,
    periodNumber: row.periodNumber,
    periodSpan: row.periodSpan,
    startTime: clock.startTime,
    endTime: clock.endTime,
    slotType: row.slotType,
    courseCode: row.courseCode,
    courseTitle: row.courseTitle,
    room: row.room,
    batchOrSection: row.batchOrSection,
  };
}

export function mapAuditLogRow(row: {
  id: string;
  timetableId: string | null;
  classId: string;
  actorUserId: string | null;
  actor: { fullName: string } | null;
  action: string;
  summary: string;
  createdAt: Date;
}): TimetableAuditRecord {
  return {
    id: row.id,
    timetableId: row.timetableId,
    classId: row.classId,
    actorUserId: row.actorUserId,
    actorName: row.actor?.fullName ?? null,
    action: row.action,
    summary: row.summary,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapVersionSummaryRow(row: {
  id: string;
  classId: string;
  academicTerm: string;
  version: number;
  status: TimetableStatus;
  publishedAt: Date | null;
  createdAt: Date;
}): TimetableVersionSummary {
  return {
    ...row,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
