import React from 'react';

import { HStack, Skeleton, SkeletonCard, VStack } from '../../components';

/** Layout-matched skeleton placeholder for Student Assignments loading state. */
export function StudentAssignmentsSkeleton() {
  return (
    <VStack gap={16} testID="student-assignments-skeleton">
      <Skeleton width="100%" height={44} radius="pill" />
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}

/** Layout-matched skeleton placeholder for Faculty Assignments loading state. */
export function FacultyAssignmentsSkeleton() {
  return (
    <VStack gap={16} testID="faculty-assignments-skeleton">
      <HStack gap={8}>
        <Skeleton width="48%" height={44} radius="pill" />
        <Skeleton width="48%" height={44} radius="pill" />
      </HStack>
      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}
