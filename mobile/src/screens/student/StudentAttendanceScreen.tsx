import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  OfflineBanner,
  RefreshControl,
  Tag,
  Text,
  VStack,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { CAMPUS_RULES } from '../../config/campusRules';
import { StudentAttendanceSkeleton } from '../../features/attendance/AttendanceSkeleton';
import { StudentAttendanceContent } from '../../features/attendance/StudentAttendanceContent';
import { useStudentAttendance } from '../../features/attendance/useStudentAttendance';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import type { AttendanceRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface StudentAttendanceScreenProps {
  readonly repository?: AttendanceRepository;
  readonly isOffline?: boolean;
}

/**
 * Screen 6 (Student): Overall AttendanceRing, low-attendance warning from CAMPUS_RULES,
 * per-subject breakdown, pull-to-refresh, offline banner, and __DEV__ sample fixture mode.
 */
export function StudentAttendanceScreen({
  repository,
  isOffline = false,
}: StudentAttendanceScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const scrollRef = useTabScrollToTop();
  const bottomPadding = useTabBarBottomPadding(spacing[20]);
  const nav = navigation as { navigate: (route: string) => void };

  const {
    data,
    threshold,
    isSampleActive,
    isLoading,
    isRefetching,
    isError,
    errorMessage,
    isEmpty,
    refetch,
  } = useStudentAttendance(repository);

  return (
    <SafeAreaView
      testID="student-attendance-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scrollRef}
        testID="student-attendance-scroll"
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
        contentContainerStyle={{
          padding: spacing[16],
          paddingBottom: bottomPadding,
          gap: spacing[16],
        }}
      >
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
          <Text variant="caption" tone="accent">
            MIN THRESHOLD · {threshold}%
          </Text>
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">Attendance</Text>
          <Text variant="bodySmall" tone="secondary">
            Overall standing and subject breakdown (minimum{' '}
            {CAMPUS_RULES.lowAttendanceThresholdPercent}% required)
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void refetch()}
          testID="student-attendance-offline"
        />

        {isLoading ? (
          <StudentAttendanceSkeleton />
        ) : isError ? (
          <ErrorState
            testID="student-attendance-error"
            title="Could not load attendance"
            message={errorMessage}
            onRetry={() => void refetch()}
          />
        ) : isEmpty || !data ? (
          <EmptyState
            testID="student-attendance-empty"
            icon="check-circle-2"
            title="No attendance recorded"
            message="Attendance summaries will appear once classes are logged for this term."
          />
        ) : (
          <StudentAttendanceContent overview={data} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
