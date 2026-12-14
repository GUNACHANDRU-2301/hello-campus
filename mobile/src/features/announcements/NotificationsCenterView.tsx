import React from 'react';

import {
  Banner,
  Button,
  Card,
  EmptyState,
  HStack,
  NotificationItem,
  SectionHeader,
  VStack,
} from '../../components';
import type { IconName } from '../../components';
import type { NotificationItemModel, NotificationTargetKind } from '../../repositories/types';
import { formatShortMonthDay } from '../shared/dateFormat';
import type { NotificationDayGroup } from './announcementHelpers';

export interface NotificationsCenterViewProps {
  readonly groups: readonly NotificationDayGroup[];
  readonly unreadCount: number;
  readonly isMarkingAllRead: boolean;
  readonly notifError: string | null;
  readonly notifSuccess: string | null;
  readonly onOpenNotification: (item: NotificationItemModel) => void;
  readonly onMarkAllRead: () => void;
}

const TARGET_ICON: Record<NotificationTargetKind, IconName> = {
  announcement: 'megaphone',
  assignment: 'clipboard-list',
  attendance: 'check-circle-2',
  timetable: 'calendar',
  materials: 'folder-open',
  event: 'sparkles',
};

/** Day-grouped Notifications Center with tap-to-open navigation and repository mark-all-read. */
export function NotificationsCenterView({
  groups,
  unreadCount,
  isMarkingAllRead,
  notifError,
  notifSuccess,
  onOpenNotification,
  onMarkAllRead,
}: NotificationsCenterViewProps) {
  return (
    <VStack gap={16} testID="notifications-center-view">
      <HStack justify="space-between" wrap="wrap" gap={8}>
        <SectionHeader
          title="Notifications"
          subtitle={unreadCount > 0 ? `${unreadCount} unread alert(s)` : 'All caught up'}
        />
        <Button
          testID="notifications-mark-all-read-btn"
          variant="secondary"
          size="md"
          label="Mark all read"
          leftIcon="check"
          loading={isMarkingAllRead}
          disabled={isMarkingAllRead || unreadCount === 0}
          onPress={onMarkAllRead}
        />
      </HStack>

      {notifError ? (
        <Banner
          testID="notifications-error-banner"
          tone="danger"
          title="Notification update failed"
          message={notifError}
        />
      ) : null}

      {notifSuccess ? (
        <Banner
          testID="notifications-success-banner"
          tone="success"
          title="Notifications updated"
          message={notifSuccess}
        />
      ) : null}

      {groups.length > 0 ? (
        <VStack gap={16} testID="notifications-day-groups">
          {groups.map((group) => (
            <VStack key={group.dayLabel} gap={8} testID={`notification-group-${group.dayLabel}`}>
              <SectionHeader title={group.dayLabel} />
              <Card variant="outlined" padding={12}>
                <VStack gap={4}>
                  {group.items.map((item) => (
                    <NotificationItem
                      key={item.id}
                      testID={`notification-item-${item.id}`}
                      title={item.title}
                      body={item.body}
                      timeLabel={formatShortMonthDay(item.createdAtIso, 'Recent')}
                      icon={TARGET_ICON[item.targetKind]}
                      isUnread={item.isUnread}
                      onPress={() => onOpenNotification(item)}
                    />
                  ))}
                </VStack>
              </Card>
            </VStack>
          ))}
        </VStack>
      ) : (
        <EmptyState
          testID="notifications-empty"
          icon="bell"
          title="No notifications yet"
          message="Alerts for notices, tasks, materials, and attendance will appear here."
        />
      )}
    </VStack>
  );
}
