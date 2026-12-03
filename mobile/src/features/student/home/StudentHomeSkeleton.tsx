import React from 'react';

import { Box, HStack, Skeleton, SkeletonCard, VStack } from '../../../components';

/** Layout-matched skeleton placeholder for Student Home loading state. */
export function StudentHomeSkeleton() {
  return (
    <VStack gap={16} testID="student-home-skeleton">
      <HStack gap={8}>
        <Skeleton width={88} height={36} radius="pill" />
        <Skeleton width={88} height={36} radius="pill" />
        <Skeleton width={88} height={36} radius="pill" />
      </HStack>

      <SkeletonCard />

      <HStack gap={12}>
        <Box bg="surface" p={16} radius="xl" border style={{ flex: 1 }}>
          <VStack gap={8}>
            <Skeleton width="60%" height={14} radius="pill" />
            <Skeleton width="45%" height={28} radius="md" />
          </VStack>
        </Box>
        <Box bg="surface" p={16} radius="xl" border style={{ flex: 1 }}>
          <VStack gap={8}>
            <Skeleton width="60%" height={14} radius="pill" />
            <Skeleton width="45%" height={28} radius="md" />
          </VStack>
        </Box>
      </HStack>

      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}
