import type { PrismaClient } from '@prisma/client';

import { NotFoundError } from '../../errors/AppError';
import type { UpsertCalendarInput } from './calendar.schema';

export interface CalendarDayRecord {
  readonly id: string;
  readonly date: string;
  readonly scopeKey: string;
  readonly departmentId: string | null;
  readonly dayOrder: number | null;
  readonly isHoliday: boolean;
  readonly holidayReason: string | null;
}

export interface CalendarRepository {
  resolveForDate(dateStr: string, departmentId?: string | null): Promise<CalendarDayRecord | null>;
  listRange(filter: {
    readonly fromDate?: Date;
    readonly toDate?: Date;
    readonly scopeKeys?: readonly string[];
  }): Promise<readonly CalendarDayRecord[]>;
  upsert(actorUserId: string, input: UpsertCalendarInput): Promise<CalendarDayRecord>;
  findStudentDepartmentId(userId: string): Promise<string | null>;
}

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function mapRow(row: {
  id: string;
  calendarDate: Date;
  scopeKey: string;
  departmentId: string | null;
  dayOrder: number | null;
  isHoliday: boolean;
  holidayReason: string | null;
}): CalendarDayRecord {
  return {
    id: row.id,
    date: formatDate(row.calendarDate),
    scopeKey: row.scopeKey,
    departmentId: row.departmentId,
    dayOrder: row.dayOrder,
    isHoliday: row.isHoliday,
    holidayReason: row.holidayReason,
  };
}

/** Prisma repository for per-date academic Day Order calendar entries. */
export function createCalendarRepository(prisma: PrismaClient): CalendarRepository {
  return {
    async resolveForDate(dateStr, departmentId) {
      const target = toUtcDate(dateStr);
      if (departmentId) {
        const deptEntry = await prisma.academicCalendarDay.findUnique({
          where: { calendarDate_scopeKey: { calendarDate: target, scopeKey: departmentId } },
        });
        if (deptEntry) return mapRow(deptEntry);
      }
      const campusEntry = await prisma.academicCalendarDay.findUnique({
        where: { calendarDate_scopeKey: { calendarDate: target, scopeKey: 'CAMPUS' } },
      });
      return campusEntry ? mapRow(campusEntry) : null;
    },

    async listRange(filter) {
      const rows = await prisma.academicCalendarDay.findMany({
        where: {
          ...(filter.scopeKeys ? { scopeKey: { in: [...filter.scopeKeys] } } : {}),
          ...(filter.fromDate || filter.toDate
            ? {
                calendarDate: {
                  ...(filter.fromDate ? { gte: filter.fromDate } : {}),
                  ...(filter.toDate ? { lte: filter.toDate } : {}),
                },
              }
            : {}),
        },
        orderBy: [{ calendarDate: 'asc' }, { scopeKey: 'asc' }],
      });
      return rows.map(mapRow);
    },

    async upsert(actorUserId, input) {
      if (input.departmentId) {
        const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
        if (!dept) throw new NotFoundError('Department not found');
      }
      const scopeKey = input.departmentId ?? 'CAMPUS';
      const target = toUtcDate(input.date);
      const saved = await prisma.academicCalendarDay.upsert({
        where: { calendarDate_scopeKey: { calendarDate: target, scopeKey } },
        update: {
          dayOrder: input.isHoliday ? null : (input.dayOrder ?? null),
          isHoliday: input.isHoliday,
          holidayReason: input.holidayReason ?? null,
          updatedByUserId: actorUserId,
        },
        create: {
          calendarDate: target,
          scopeKey,
          departmentId: input.departmentId ?? null,
          dayOrder: input.isHoliday ? null : (input.dayOrder ?? null),
          isHoliday: input.isHoliday,
          holidayReason: input.holidayReason ?? null,
          updatedByUserId: actorUserId,
        },
      });
      return mapRow(saved);
    },

    async findStudentDepartmentId(userId) {
      const stu = await prisma.studentProfile.findUnique({
        where: { userId },
        select: { departmentId: true },
      });
      return stu?.departmentId ?? null;
    },
  };
}
