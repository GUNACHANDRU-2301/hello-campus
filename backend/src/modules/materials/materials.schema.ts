import { z } from 'zod';

export const listMaterialsQuerySchema = z.object({
  courseCode: z.string().trim().min(1).max(32).optional(),
});

export const createMaterialBodySchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(180),
  courseCode: z.string().trim().min(1, 'courseCode is required').max(32),
  classId: z.string().uuid().optional(),
});

export type CreateMaterialBody = z.infer<typeof createMaterialBodySchema>;
