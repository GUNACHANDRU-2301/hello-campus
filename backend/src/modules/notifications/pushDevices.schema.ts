import { z } from 'zod';

const fcmTokenSchema = z
  .string()
  .trim()
  .min(10, 'FCM device token is too short')
  .max(512, 'FCM device token exceeds maximum length')
  .refine((val) => !/\s/.test(val), 'FCM device token must not contain whitespace');

export const devicePlatformSchema = z.enum(['android', 'ios', 'web']);

export const registerDeviceTokenSchema = z.object({
  token: fcmTokenSchema,
  platform: devicePlatformSchema.default('android'),
  deviceLabel: z.string().trim().min(1).max(120).optional(),
});

export const refreshDeviceTokenSchema = z.object({
  token: fcmTokenSchema,
  previousToken: fcmTokenSchema.optional(),
  platform: devicePlatformSchema.default('android'),
  deviceLabel: z.string().trim().min(1).max(120).optional(),
});

export const unregisterDeviceTokenSchema = z.object({
  token: fcmTokenSchema,
});

export const updateNotificationPreferencesSchema = z.object({
  announcements: z.boolean(),
  assignments: z.boolean(),
  timetableAndAttendance: z.boolean(),
});

export type DevicePlatform = z.infer<typeof devicePlatformSchema>;
export type RegisterDeviceTokenInput = z.infer<typeof registerDeviceTokenSchema>;
export type RefreshDeviceTokenInput = z.infer<typeof refreshDeviceTokenSchema>;
export type UnregisterDeviceTokenInput = z.infer<typeof unregisterDeviceTokenSchema>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
