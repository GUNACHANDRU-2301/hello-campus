import { z } from 'zod';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const substitutionIdParamSchema = z.object({
  substitutionId: z.string().uuid(),
});

export const listSubstitutionsQuerySchema = z.object({
  classId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  date: z.string().regex(ISO_DATE_RE, 'date must be YYYY-MM-DD').optional(),
  status: z.enum(['ACTIVE', 'CANCELLED']).optional(),
});

export const createSubstitutionBodySchema = z.object({
  timetableSlotId: z.string().uuid(),
  date: z.string().regex(ISO_DATE_RE, 'date must be YYYY-MM-DD'),
  substituteFacultyId: z.string().uuid(),
  reason: z.string().trim().max(255).optional(),
});

export type ListSubstitutionsQuery = z.infer<typeof listSubstitutionsQuerySchema>;
export type CreateSubstitutionBody = z.infer<typeof createSubstitutionBodySchema>;
