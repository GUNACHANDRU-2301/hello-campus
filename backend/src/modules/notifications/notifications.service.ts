import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { NotificationsRepository } from './notifications.repository';
import type { ListNotificationsQuery } from './notifications.schema';
import { type NotificationsPageDto, mapNotificationToDto } from './notifications.types';

export interface NotificationsService {
  listOwnNotifications(
    actor: AuthenticatedUser,
    query: ListNotificationsQuery
  ): Promise<NotificationsPageDto>;
  markNotificationRead(actor: AuthenticatedUser, notificationId: string): Promise<void>;
  markAllNotificationsRead(actor: AuthenticatedUser): Promise<{ readonly updatedCount: number }>;
}

/** Coordinates strict per-user notification reads and read-state transitions. */
export function createNotificationsService(repo: NotificationsRepository): NotificationsService {
  return {
    async listOwnNotifications(actor, query) {
      const { rows, unreadCount, nextCursor } = await repo.listForUser(actor.id, query);
      return {
        notifications: rows.map(mapNotificationToDto),
        unreadCount,
        nextCursor,
      };
    },

    async markNotificationRead(actor, notificationId) {
      const existing = await repo.findById(notificationId);
      if (!existing) throw new NotFoundError('Notification not found');
      if (existing.userId !== actor.id) {
        throw new ForbiddenError('You cannot read or modify another user notification');
      }
      if (!existing.isUnread) return;
      await repo.markRead(existing.id);
    },

    async markAllNotificationsRead(actor) {
      const updatedCount = await repo.markAllRead(actor.id);
      return { updatedCount };
    },
  };
}
