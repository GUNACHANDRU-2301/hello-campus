import { z } from 'zod';

import { parseIsoDateOnly, validatePasswordStrength } from '../auth/auth.policy';

const identityBaseSchema = z.object({
  email: z.string().trim().email().max(320),
  fullName: z.string().trim().min(2).max(160),
});

const strongPasswordField = z
  .string()
  .max(256)
  .superRefine((val, ctx) => {
    const msg = validatePasswordStrength(val);
    if (msg) ctx.addIssue({ code: z.ZodIssueCode.custom, message: msg });
  });

const baseWithPasswordSchema = identityBaseSchema.extend({
  password: strongPasswordField,
});

export const createUserSchema = z.discriminatedUnion('accountType', [
  identityBaseSchema.extend({
    accountType: z.literal('STUDENT'),
    rollNumber: z.string().trim().min(2).max(48),
    dateOfBirth: z
      .string()
      .trim()
      .refine((val) => parseIsoDateOnly(val) !== null, {
        message: 'Valid student dateOfBirth (YYYY-MM-DD) is required',
      }),
    departmentId: z.string().uuid(),
    classId: z.string().uuid(),
  }),
  baseWithPasswordSchema.extend({
    accountType: z.literal('FACULTY'),
    staffId: z.string().trim().min(2).max(48),
    initials: z.string().trim().toUpperCase().min(1).max(16),
    designation: z.string().trim().max(120).optional(),
    departmentIds: z.array(z.string().uuid()).min(1, 'At least one departmentId is required'),
  }),
  baseWithPasswordSchema.extend({
    accountType: z.literal('DEPARTMENT_ADMIN'),
    departmentId: z.string().uuid(),
  }),
  baseWithPasswordSchema.extend({
    accountType: z.literal('COLLEGE_ADMIN'),
  }),
  baseWithPasswordSchema.extend({
    accountType: z.literal('SUPER_ADMIN'),
  }),
]);

export const listUsersQuerySchema = z.object({
  departmentId: z.string().uuid().optional(),
});

export const userIdParamSchema = z.object({
  userId: z.string().uuid(),
});

export const importTemplateQuerySchema = z.object({
  accountType: z.enum(['STUDENT', 'FACULTY']).default('STUDENT'),
});

export const bulkImportBodySchema = z.object({
  accountType: z.enum(['STUDENT', 'FACULTY']),
});

export const resetPasswordBodySchema = z.object({
  temporaryPassword: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    strongPasswordField.optional()
  ),
});

export const updateStudentSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160).optional(),
    rollNumber: z.string().trim().min(2).max(48).optional(),
  })
  .refine((data) => data.fullName !== undefined || data.rollNumber !== undefined, {
    message: 'Provide fullName or rollNumber to update',
  });

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ListUsersQueryInput = z.infer<typeof listUsersQuerySchema>;
export type ResetPasswordBodyInput = z.infer<typeof resetPasswordBodySchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
