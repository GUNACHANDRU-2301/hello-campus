import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const upsertCalendarSchema = z
  .object({
    date: z.string().regex(isoDateRegex, 'date must be YYYY-MM-DD'),
    departmentId: z.string().uuid().nullable().optional(),
    dayOrder: z.number().int().min(1).max(10).nullable().optional(),
    isHoliday: z.boolean().default(false),
    holidayReason: z.string().trim().max(160).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (!val.isHoliday && (val.dayOrder === null || val.dayOrder === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dayOrder'],
        message: 'dayOrder is required when isHoliday is false',
      });
    }
  });

export const calendarRangeQuerySchema = z.object({
  from: z.string().regex(isoDateRegex).optional(),
  to: z.string().regex(isoDateRegex).optional(),
  departmentId: z.string().uuid().optional(),
});

export const todayQuerySchema = z.object({
  date: z.string().regex(isoDateRegex).optional(),
});

export type UpsertCalendarInput = z.infer<typeof upsertCalendarSchema>;
export type CalendarRangeQueryInput = z.infer<typeof calendarRangeQuerySchema>;
export type TodayQueryInput = z.infer<typeof todayQuerySchema>;
