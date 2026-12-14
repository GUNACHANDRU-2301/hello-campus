import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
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
import { FacultyHomeContent } from '../../features/faculty/home/FacultyHomeContent';
import { FacultyHomeSkeleton } from '../../features/faculty/home/FacultyHomeSkeleton';
import { useFacultyHomeData } from '../../features/faculty/home/useFacultyHomeData';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import type { FacultyHomeRepositories } from '../../repositories/campusRepositories';
import { useTheme } from '../../theme';

export interface FacultyHomeScreenProps {
  readonly repositories?: FacultyHomeRepositories;
  readonly isOffline?: boolean;
}

/**
 * Screen 4: Faculty Home — today's classes, quick "Mark attendance" action,
 * pending submissions, and announcements via TanStack Query.
 */
export function FacultyHomeScreen({ repositories, isOffline = false }: FacultyHomeScreenProps) {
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
    data,
    unreadNotificationCount,
    visibleClasses,
    currentPeriodNumber,
    totalPendingSubmissions,
    refetch,
  } = useFacultyHomeData(repositories);

  const nav = navigation as {
    navigate: (route: string, params?: Record<string, unknown>) => void;
  };

  return (
    <SafeAreaView
      testID="faculty-home-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scrollRef}
        testID="faculty-home-scroll"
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
            testID="faculty-home-notifications-btn"
            badgeTestID="faculty-home-notifications-badge"
          />
        </HStack>

        <VStack gap={4}>
          <Text variant="bodySmall" tone="secondary">
            {greetingSubtitle}
          </Text>
          <Text variant="h1" testID="faculty-home-greeting">
            {greetingHeadline}
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void refetch()}
          testID="faculty-home-offline"
        />

        <WakingUpBanner testID="faculty-home-waking-up" />

        {isLoading ? (
          <FacultyHomeSkeleton />
        ) : isError ? (
          <ErrorState
            testID="faculty-home-error"
            title="Could not load faculty home"
            message={errorMessage}
            onRetry={() => void refetch()}
          />
        ) : data ? (
          <FacultyHomeContent
            data={data}
            visibleClasses={visibleClasses}
            currentPeriodNumber={currentPeriodNumber}
            now={now}
            totalPendingSubmissions={totalPendingSubmissions}
            onMarkAttendance={(sessionId) =>
              nav.navigate(
                'FacultyAttendanceTab',
                sessionId ? { initialSessionId: sessionId } : undefined
              )
            }
            onNewAssignment={() =>
              nav.navigate('FacultyAssignmentsTab', { initialMode: 'create' })
            }
            onUploadMaterial={() => nav.navigate('Materials', { initialMode: 'upload' })}
            onPostNotice={() => nav.navigate('Announcements', { initialSection: 'create' })}
            onOpenClasses={() => nav.navigate('ClassesTab')}
            onOpenAssignments={() => nav.navigate('FacultyAssignmentsTab')}
            onOpenAnnouncements={() => nav.navigate('Announcements')}
            onOpenEvents={() => nav.navigate('Events', { initialTab: 'today' })}
            onOpenEventDetails={(ev) =>
              nav.navigate('EventDetails', { eventId: ev.id, initialEvent: ev })
            }
            onRetryEvents={() => void refetch()}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
