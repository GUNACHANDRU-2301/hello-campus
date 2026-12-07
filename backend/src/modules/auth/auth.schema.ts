import { z } from 'zod';

import { validatePasswordStrength } from './auth.policy';

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(320).optional(),
    email: z.string().trim().min(1).max(320).optional(),
    password: z.string().min(1, 'Password is required').max(256),
    deviceLabel: z.string().trim().max(120).optional(),
  })
  .superRefine((val, ctx) => {
    const raw = (val.identifier ?? val.email ?? '').trim();
    if (!raw) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['identifier'],
        message: 'Register number, staff ID, or email is required',
      });
      return;
    }
    if (raw.includes('@') && !z.string().email().safeParse(raw).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['identifier'],
        message: 'Valid institutional email is required',
      });
    }
  });

export const refreshSchema = z.object({
  refreshToken: z.string().trim().min(20, 'Valid refresh token is required').max(512),
  deviceLabel: z.string().trim().max(120).optional(),
});

export const logoutSchema = z.object({
  refreshToken: z.string().trim().min(20).max(512).optional(),
  allDevices: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(256),
  newPassword: z
    .string()
    .max(256, 'New password is too long')
    .superRefine((val, ctx) => {
      const msg = validatePasswordStrength(val);
      if (msg) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: msg });
      }
    }),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
