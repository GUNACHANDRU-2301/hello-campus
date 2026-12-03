import { z } from 'zod';

export const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{2,63}$/, 'Role code must be UPPER_SNAKE_CASE (3-64 chars)'),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(320).optional(),
  isWebOnly: z.boolean().default(false),
  permissionCodes: z.array(z.string().trim().min(2).max(96)).default(['auth:self']),
});

export const assignRoleSchema = z.object({
  targetUserId: z.string().uuid('targetUserId must be a valid UUID'),
  roleCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{2,63}$/),
  scopeType: z.enum(['CAMPUS', 'DEPARTMENT', 'HOSTEL', 'CLASS']).default('CAMPUS'),
  scopeId: z.string().trim().max(64).default(''),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;
