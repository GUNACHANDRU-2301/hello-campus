import type { PrismaClient } from '@prisma/client';

import type { ListNotificationsQuery } from './notifications.schema';
import type { NotificationRawRecord } from './notifications.types';

export interface NotificationsRepository {
  listForUser(
    userId: string,
    query: ListNotificationsQuery
  ): Promise<{
    readonly rows: readonly NotificationRawRecord[];
    readonly unreadCount: number;
    readonly nextCursor: string | null;
  }>;
  findById(notificationId: string): Promise<NotificationRawRecord | null>;
  markRead(notificationId: string): Promise<void>;
  markAllRead(userId: string): Promise<number>;
}

const NOTIFICATION_SELECT = {
  id: true,
  userId: true,
  title: true,
  body: true,
  targetKind: true,
  targetId: true,
  isUnread: true,
  createdAt: true,
} as const;

/** Prisma repository enforcing strict per-user notification queries and bulk read-all updates. */
export function createNotificationsRepository(prisma: PrismaClient): NotificationsRepository {
  return {
    async listForUser(userId, query) {
      const where = {
        userId,
        ...(query.unreadOnly === true ? { isUnread: true } : {}),
      };
      const [fetched, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: query.limit + 1,
          ...(query.cursor
            ? { cursor: { id: query.cursor }, skip: 1 }
            : query.offset > 0
              ? { skip: query.offset }
              : {}),
          select: NOTIFICATION_SELECT,
        }),
        prisma.notification.count({ where: { userId, isUnread: true } }),
      ]);

      const hasMore = fetched.length > query.limit;
      const rows = hasMore ? fetched.slice(0, query.limit) : fetched;
      const nextCursor = hasMore ? (rows[rows.length - 1]?.id ?? null) : null;
      return { rows, unreadCount, nextCursor };
    },

    findById(notificationId) {
      return prisma.notification.findUnique({
        where: { id: notificationId },
        select: NOTIFICATION_SELECT,
      });
    },

    async markRead(notificationId) {
      await prisma.notification.update({
        where: { id: notificationId },
        data: { isUnread: false },
      });
    },

    async markAllRead(userId) {
      const res = await prisma.notification.updateMany({
        where: { userId, isUnread: true },
        data: { isUnread: false },
      });
      return res.count;
    },
  };
}
