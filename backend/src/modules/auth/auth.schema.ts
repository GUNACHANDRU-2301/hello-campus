import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Valid institutional email is required').max(320),
  password: z.string().min(1, 'Password is required').max(256),
  deviceLabel: z.string().trim().max(120).optional(),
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
    .min(8, 'New password must be at least 8 characters')
    .max(256, 'New password is too long'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
