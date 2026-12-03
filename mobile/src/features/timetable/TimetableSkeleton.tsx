import React from 'react';

import { HStack, Skeleton, SkeletonCard, VStack } from '../../components';

/** Layout-matched skeleton placeholder for Timetable loading state. */
export function TimetableSkeleton() {
  return (
    <VStack gap={16} testID="timetable-skeleton">
      <HStack gap={8}>
        <Skeleton width={80} height={36} radius="pill" />
        <Skeleton width={80} height={36} radius="pill" />
        <Skeleton width={80} height={36} radius="pill" />
      </HStack>
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}
