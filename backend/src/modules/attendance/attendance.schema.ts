import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const slotIdParamSchema = z.object({
  slotId: z.string().uuid(),
});

export const classIdParamSchema = z.object({
  classId: z.string().uuid(),
});

export const attendanceDateQuerySchema = z.object({
  date: z.string().regex(isoDateRegex, 'date must be YYYY-MM-DD').optional(),
});

export const attendanceStatusSchema = z.enum(['present', 'absent', 'late', 'onDuty']);

export const submitAttendanceSchema = z.object({
  date: z.string().regex(isoDateRegex, 'date must be YYYY-MM-DD').optional(),
  reason: z.string().trim().min(3).max(200).optional(),
  records: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: attendanceStatusSchema,
      })
    )
    .min(1, 'At least one student attendance record is required')
    .max(250),
});

export type SubmitAttendanceInput = z.infer<typeof submitAttendanceSchema>;
export type AttendanceDateQueryInput = z.infer<typeof attendanceDateQuerySchema>;
