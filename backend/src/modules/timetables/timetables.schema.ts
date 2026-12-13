import { z } from 'zod';

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const periodSchema = z
  .object({
    periodNumber: z.number().int().min(1).max(12),
    startTime: z.string().regex(hhmmRegex, 'startTime must be HH:mm'),
    endTime: z.string().regex(hhmmRegex, 'endTime must be HH:mm'),
  })
  .superRefine((p, ctx) => {
    if (p.startTime >= p.endTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: `Period ${p.periodNumber}: start must be before end`,
      });
    }
  });

export const breakSchema = z
  .object({
    afterPeriod: z.number().int().min(1).max(12),
    label: z.string().trim().min(1).max(40),
    durationLabel: z.string().trim().min(1).max(32),
    startTime: z.string().regex(hhmmRegex, 'startTime must be HH:mm'),
    endTime: z.string().regex(hhmmRegex, 'endTime must be HH:mm'),
  })
  .superRefine((b, ctx) => {
    if (b.startTime >= b.endTime) {
      const label = b.label.trim() || `Break after P${b.afterPeriod}`;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: `${label} (after Period ${b.afterPeriod}): start must be before end`,
      });
    }
  });

export const upsertTimetableConfigSchema = z
  .object({
    dayOrderCycleLength: z.number().int().min(1).max(10).default(6),
    periodsPerDay: z.number().int().min(1).max(12),
    periods: z.array(periodSchema).min(1).max(12),
    breaks: z.array(breakSchema).max(6).default([]),
  })
  .superRefine((val, ctx) => {
    if (val.periods.length !== val.periodsPerDay) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periods'],
        message: 'periods array length must match periodsPerDay',
      });
    }
    const nums = new Set(val.periods.map((p) => p.periodNumber));
    if (nums.size !== val.periods.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periods'],
        message: 'periodNumber values must be unique',
      });
    }
    const ordered = [...val.periods].sort((a, b) => a.periodNumber - b.periodNumber);
    for (let i = 1; i < ordered.length; i += 1) {
      const prev = ordered[i - 1]!;
      const cur = ordered[i]!;
      if (cur.startTime < prev.endTime && prev.startTime < cur.endTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['periods', i, 'startTime'],
          message: `Period ${cur.periodNumber}: overlaps Period ${prev.periodNumber}`,
        });
      }
    }
  });

export const slotInputSchema = z.object({
  dayOrder: z.number().int().min(1).max(10),
  periodNumber: z.number().int().min(1).max(12),
  periodSpan: z.number().int().min(1).max(6).default(1),
  slotType: z.enum(['THEORY', 'PRACTICAL', 'PROJECT', 'LIBRARY', 'FREE']).default('THEORY'),
  // Course Code removed from timetable UI; kept optional & ignored for backward-compatible clients.
  courseCode: z.string().trim().max(32).optional(),
  courseTitle: z.string().trim().min(1).max(160),
  room: z.string().trim().min(1).max(64),
  batchOrSection: z.string().trim().max(32).nullable().optional(),
  facultyIds: z.array(z.string().uuid()).max(6).default([]),
});

export const saveDraftSchema = z.object({
  academicTerm: z.string().trim().min(2).max(48),
  slots: z.array(slotInputSchema).min(1, 'At least one timetable slot is required'),
});

export const classIdParamSchema = z.object({ classId: z.string().uuid() });
export const timetableIdParamSchema = z.object({ timetableId: z.string().uuid() });
export const termQuerySchema = z.object({
  academicTerm: z.string().trim().min(1).max(48).optional(),
});
export const myTimetableQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD').optional(),
});

export type UpsertTimetableConfigInput = z.infer<typeof upsertTimetableConfigSchema>;
export type SaveDraftInput = z.infer<typeof saveDraftSchema>;
export type SlotDraftInput = z.infer<typeof slotInputSchema>;
