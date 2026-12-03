import { z } from 'zod';

export const createDepartmentSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,24}$/, 'Department code must be 2-24 uppercase alphanumeric/hyphen chars'),
  name: z.string().trim().min(2).max(160),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  isActive: z.boolean().optional(),
});

export const idParamsSchema = z.object({
  id: z.string().uuid('Invalid UUID parameter'),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
