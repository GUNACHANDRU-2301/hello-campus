import { z } from 'zod';

const baseUserSchema = z.object({
  email: z.string().trim().email().max(320),
  fullName: z.string().trim().min(2).max(160),
  password: z.string().min(8, 'Initial password must be at least 8 characters').max(256),
});

export const createUserSchema = z.discriminatedUnion('accountType', [
  baseUserSchema.extend({
    accountType: z.literal('STUDENT'),
    rollNumber: z.string().trim().min(2).max(48),
    departmentId: z.string().uuid(),
    classId: z.string().uuid(),
  }),
  baseUserSchema.extend({
    accountType: z.literal('FACULTY'),
    staffId: z.string().trim().min(2).max(48),
    initials: z.string().trim().toUpperCase().min(1).max(16),
    designation: z.string().trim().max(120).optional(),
    departmentIds: z.array(z.string().uuid()).min(1, 'At least one departmentId is required'),
  }),
  baseUserSchema.extend({
    accountType: z.literal('DEPARTMENT_ADMIN'),
    departmentId: z.string().uuid(),
  }),
  baseUserSchema.extend({
    accountType: z.literal('COLLEGE_ADMIN'),
  }),
  baseUserSchema.extend({
    accountType: z.literal('SUPER_ADMIN'),
  }),
]);

export const listUsersQuerySchema = z.object({
  departmentId: z.string().uuid().optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ListUsersQueryInput = z.infer<typeof listUsersQuerySchema>;
