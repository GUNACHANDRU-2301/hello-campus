import React from 'react';

import {
  HStack,
  Logo,
  OfflineBanner,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';

export function AnnouncementsScreenHeader({
  isSampleActive,
  isLoading,
  isError,
  unreadNotificationCount,
  isOffline,
  onRetry,
  onOpenDesignSystem,
}: {
  readonly isSampleActive: boolean;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly unreadNotificationCount: number;
  readonly isOffline: boolean;
  readonly onRetry: () => void;
  readonly onOpenDesignSystem: () => void;
}) {
  return (
    <>
      <HStack justify="space-between">
        <HStack gap={8}>
          <Logo variant="mark" size={28} enforceClearSpace={false} />
          {__DEV__ && isSampleActive ? (
            <Tag
              label="Sample data"
              tone="warning"
              icon="sparkles"
              size="sm"
              testID="sample-data-badge"
            />
          ) : null}
        </HStack>
        {!isLoading && !isError ? (
          <Text variant="caption" tone="accent">
            {unreadNotificationCount} UNREAD
          </Text>
        ) : null}
      </HStack>

      <VStack gap={4}>
        <Text variant="h1">Announcements</Text>
        <Text variant="bodySmall" tone="secondary">
          Campus bulletins, priority alerts, and notification history
        </Text>
      </VStack>

      {__DEV__ ? <DevRoleSwitcher onOpenDesignSystem={onOpenDesignSystem} /> : null}

      <OfflineBanner visible={isOffline} onRetry={onRetry} testID="announcements-offline" />

      <WakingUpBanner />
    </>
  );
}
