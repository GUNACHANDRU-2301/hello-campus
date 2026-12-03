import React from 'react';

import { HStack, Skeleton, SkeletonCard, VStack } from '../../components';

/** Layout-matched skeleton placeholder for Student Attendance loading state. */
export function StudentAttendanceSkeleton() {
  return (
    <VStack gap={16} testID="student-attendance-skeleton">
      <HStack gap={16}>
        <Skeleton width={112} height={112} radius="pill" />
        <VStack gap={8} style={{ flex: 1 }}>
          <Skeleton width="70%" height={20} radius="sm" />
          <Skeleton width="90%" height={14} radius="sm" />
          <Skeleton width="55%" height={14} radius="sm" />
        </VStack>
      </HStack>
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}

/** Layout-matched skeleton placeholder for Faculty Attendance roll-call loading state. */
export function FacultyAttendanceSkeleton() {
  return (
    <VStack gap={16} testID="faculty-attendance-skeleton">
      <HStack gap={8}>
        <Skeleton width={110} height={48} radius="pill" />
        <Skeleton width={110} height={48} radius="pill" />
      </HStack>
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </VStack>
  );
}
