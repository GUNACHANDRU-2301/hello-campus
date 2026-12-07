import { z } from 'zod';

const parseBooleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
  }
  return val;
}, z.boolean());

export const listNotificationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0),
  cursor: z.string().uuid().optional(),
  unreadOnly: parseBooleanField.optional(),
});

export const notificationIdParamSchema = z.object({
  notificationId: z.string().uuid(),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
