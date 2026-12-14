import type { NotificationTargetKind } from '@prisma/client';

export type NotificationTargetKindLower =
  'announcement' | 'assignment' | 'attendance' | 'timetable' | 'materials' | 'event';

export interface NotificationDto {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly createdAtIso: string;
  readonly isUnread: boolean;
  readonly targetKind: NotificationTargetKindLower;
  readonly targetId?: string;
}

export interface NotificationRawRecord {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly body: string;
  readonly targetKind: NotificationTargetKind;
  readonly targetId: string | null;
  readonly isUnread: boolean;
  readonly createdAt: Date;
}

export interface NotificationsPageDto {
  readonly notifications: readonly NotificationDto[];
  readonly unreadCount: number;
  readonly nextCursor: string | null;
}

export function mapNotificationTargetKind(
  kind: NotificationTargetKind
): NotificationTargetKindLower {
  return kind.toLowerCase() as NotificationTargetKindLower;
}

export function mapNotificationToDto(row: NotificationRawRecord): NotificationDto {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    createdAtIso: row.createdAt.toISOString(),
    isUnread: row.isUnread,
    targetKind: mapNotificationTargetKind(row.targetKind),
    ...(row.targetId ? { targetId: row.targetId } : {}),
  };
}
