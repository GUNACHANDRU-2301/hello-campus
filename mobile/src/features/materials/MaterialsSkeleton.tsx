import React from 'react';

import { HStack, Skeleton, SkeletonCard, VStack } from '../../components';

/** Layout-matched skeleton placeholder for Screen 8 (Materials). */
export function MaterialsSkeleton() {
  return (
    <VStack gap={16} testID="materials-skeleton">
      <Skeleton width="100%" height={48} radius="pill" />
      <HStack gap={8}>
        <Skeleton width={72} height={44} radius="pill" />
        <Skeleton width={92} height={44} radius="pill" />
        <Skeleton width={92} height={44} radius="pill" />
      </HStack>
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}
