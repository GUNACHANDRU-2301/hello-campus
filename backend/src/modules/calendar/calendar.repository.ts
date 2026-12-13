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
  resolveForDate(
    dateStr: string,
    departmentIds?: string | readonly string[] | null
  ): Promise<CalendarDayRecord | null>;
  listRange(filter: {
    readonly fromDate?: Date;
    readonly toDate?: Date;
    readonly scopeKeys?: readonly string[];
  }): Promise<readonly CalendarDayRecord[]>;
  upsert(actorUserId: string, input: UpsertCalendarInput): Promise<CalendarDayRecord>;
  findStudentDepartmentId(userId: string): Promise<string | null>;
  findFacultyDepartmentIds(userId: string): Promise<readonly string[]>;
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
    async resolveForDate(dateStr, departmentIds) {
      const target = toUtcDate(dateStr);
      const priority: readonly string[] =
        typeof departmentIds === 'string'
          ? [departmentIds]
          : departmentIds
            ? [...departmentIds]
            : [];
      const rows = await prisma.academicCalendarDay.findMany({
        where: { calendarDate: target, scopeKey: { in: [...priority, 'CAMPUS'] } },
      });
      const byScope = new Map(rows.map((row) => [row.scopeKey, row]));
      const selected = priority.map((scope) => byScope.get(scope)).find(Boolean);
      const row = selected ?? byScope.get('CAMPUS');
      return row ? mapRow(row) : null;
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

    async findFacultyDepartmentIds(userId) {
      const faculty = await prisma.facultyProfile.findUnique({
        where: { userId },
        select: { departments: { select: { departmentId: true, isPrimary: true } } },
      });
      return (faculty?.departments ?? [])
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
        .map((item) => item.departmentId);
    },
  };
}
