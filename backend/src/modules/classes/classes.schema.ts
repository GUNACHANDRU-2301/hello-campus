import { z } from 'zod';

export const createClassSchema = z.object({
  departmentId: z.string().uuid('Valid departmentId UUID is required'),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,48}$/, 'Class code must be 2-48 uppercase alphanumeric/hyphen chars'),
  name: z.string().trim().min(2).max(160),
  academicBatch: z.string().trim().min(2).max(32),
  semester: z.coerce.number().int().min(1).max(12).default(1),
});

export const updateClassSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,48}$/, 'Class code must be 2-48 uppercase alphanumeric/hyphen chars')
    .optional(),
  name: z.string().trim().min(2).max(160).optional(),
  academicBatch: z.string().trim().min(2).max(32).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  isActive: z.boolean().optional(),
});

export const classQuerySchema = z.object({
  departmentId: z.string().uuid().optional(),
});

export const classIdParamsSchema = z.object({
  id: z.string().uuid('Invalid class UUID'),
});

export type CreateClassInput = z.infer<typeof createClassSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;
export type ClassQueryInput = z.infer<typeof classQuerySchema>;
