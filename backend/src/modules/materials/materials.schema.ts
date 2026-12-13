import { z } from 'zod';

export const listMaterialsQuerySchema = z.object({
  courseCode: z.string().trim().min(1).max(32).optional(),
});

export const createMaterialBodySchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(180),
  courseCode: z.string().trim().min(1).max(32).optional(),
  classId: z.string().uuid().optional(),
  subjectTitle: z.string().trim().min(1).max(160).optional(),
  courseTitle: z.string().trim().min(1).max(160).optional(),
}).refine(
  (body) => Boolean(body.subjectTitle || body.courseTitle || body.courseCode),
  { message: 'A subject title or legacy courseCode is required' }
);

export type CreateMaterialBody = z.infer<typeof createMaterialBodySchema>;
