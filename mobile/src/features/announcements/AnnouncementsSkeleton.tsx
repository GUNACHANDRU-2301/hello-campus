import React from 'react';

import { HStack, Skeleton, SkeletonCard, VStack } from '../../components';

/** Layout-matched skeleton placeholder for Screen 9 (Announcements & Notifications). */
export function AnnouncementsSkeleton() {
  return (
    <VStack gap={16} testID="announcements-skeleton">
      <Skeleton width="100%" height={48} radius="pill" />
      <HStack gap={8}>
        <Skeleton width={72} height={44} radius="pill" />
        <Skeleton width={88} height={44} radius="pill" />
        <Skeleton width={88} height={44} radius="pill" />
      </HStack>
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}
