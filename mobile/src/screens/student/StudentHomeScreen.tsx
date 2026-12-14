import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  NotificationBellButton,
  OfflineBanner,
  RefreshControl,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { StudentHomeContent } from '../../features/student/home/StudentHomeContent';
import { StudentHomeSkeleton } from '../../features/student/home/StudentHomeSkeleton';
import { useStudentHomeData } from '../../features/student/home/useStudentHomeData';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import type { StudentHomeRepositories } from '../../repositories/campusRepositories';
import { useTheme } from '../../theme';

export interface StudentHomeScreenProps {
  readonly repositories?: StudentHomeRepositories;
  readonly isOffline?: boolean;
}

/**
 * Screen 3: Student Home — greeting, Day Order, next class, timetable strip,
 * attendance ring, deadlines, and announcements via TanStack Query.
 */
export function StudentHomeScreen({ repositories, isOffline = false }: StudentHomeScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const scrollRef = useTabScrollToTop();
  const bottomPadding = useTabBarBottomPadding(spacing[20]);

  const {
    now,
    greetingHeadline,
    greetingSubtitle,
    isSampleActive,
    isLoading,
    isRefetching,
    isError,
    errorMessage,
    isEmpty,
    data,
    timetableConfig,
    unreadNotificationCount,
    visibleSlots,
    nextClass,
    liveSchedule,
    refetch,
  } = useStudentHomeData(repositories);

  const nav = navigation as {
    navigate: (route: string, params?: Record<string, unknown>) => void;
  };

  return (
    <SafeAreaView
      testID="student-home-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scrollRef}
        testID="student-home-scroll"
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
          <NotificationBellButton
            unreadCount={unreadNotificationCount}
            onPress={() => nav.navigate('Announcements', { initialSection: 'notifications' })}
            testID="student-home-notifications-btn"
            badgeTestID="student-home-notifications-badge"
          />
        </HStack>

        <VStack gap={4}>
          <Text variant="bodySmall" tone="secondary">
            {greetingSubtitle}
          </Text>
          <Text variant="h1" testID="student-home-greeting">
            {greetingHeadline}
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void refetch()}
          testID="student-home-offline"
        />

        <WakingUpBanner testID="student-home-waking-up" />

        {isLoading ? (
          <StudentHomeSkeleton />
        ) : isError ? (
          <ErrorState
            testID="student-home-error"
            title="Could not load your campus home"
            message={errorMessage}
            onRetry={() => void refetch()}
          />
        ) : isEmpty || !data ? (
          <EmptyState
            testID="student-home-empty"
            icon="calendar"
            title="Nothing scheduled yet"
            message="Your classes, attendance, and deadlines will appear here once published."
            actionLabel="Refresh"
            onAction={() => void refetch()}
          />
        ) : (
          <StudentHomeContent
            data={data}
            timetableConfig={timetableConfig}
            visibleSlots={visibleSlots}
            nextClass={nextClass}
            liveSchedule={liveSchedule}
            now={now}
            onOpenTimetable={() => nav.navigate('TimetableTab')}
            onOpenAttendance={() => nav.navigate('AttendanceTab')}
            onOpenAssignments={() => nav.navigate('AssignmentsTab')}
            onOpenAnnouncements={() => nav.navigate('Announcements')}
            onOpenEvents={() => nav.navigate('Events', { initialTab: 'today' })}
            onOpenEventDetails={(ev) =>
              nav.navigate('EventDetails', { eventId: ev.id, initialEvent: ev })
            }
            onRetryEvents={() => void refetch()}
          />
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
