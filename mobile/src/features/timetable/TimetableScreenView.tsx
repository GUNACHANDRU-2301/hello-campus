import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Banner,
  DayOrderPill,
  EmptyState,
  ErrorState,
  HStack,
  Logo,
  OfflineBanner,
  RefreshControl,
  SegmentedControl,
  Tag,
  Text,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import type { TimetableRepository } from '../../repositories/types';
import { useTheme } from '../../theme';
import { TimetableDayView } from './TimetableDayView';
import { TimetableSkeleton } from './TimetableSkeleton';
import { TimetableWeekView } from './TimetableWeekView';
import { type TimetableViewMode, useTimetableData } from './useTimetableData';

export interface TimetableScreenViewProps {
  readonly title?: string;
  readonly repository?: TimetableRepository;
  readonly isOffline?: boolean;
  readonly overrideCurrentPeriod?: number | null;
  readonly testID?: string;
}

const VIEW_OPTIONS = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
] as const;

/**
 * Screen 5: Day-Order Timetable with Day/Week toggle, current-slot highlight,
 * and breaks/lunch driven by backend TimetableConfig (with temporary CAMPUS_RULES defaults).
 */
export function TimetableScreenView({
  title = 'Timetable',
  repository,
  isOffline = false,
  overrideCurrentPeriod,
  testID = 'timetable-screen',
}: TimetableScreenViewProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const scrollRef = useTabScrollToTop();
  const bottomPadding = useTabBarBottomPadding(spacing[20]);

  const {
    config,
    periodsPerDay,
    dayLabels,
    viewMode,
    setViewMode,
    todayDayOrder,
    selectedDayOrder,
    setSelectedDayOrder,
    activePeriodNumber,
    isHoliday,
    holidayReason,
    isWorkingDay,
    selectedDaySlots,
    byDayOrder,
    isSampleActive,
    isLoading,
    isRefetching,
    isError,
    errorMessage,
    isEmpty,
    refetch,
  } = useTimetableData(repository, overrideCurrentPeriod);

  const nav = navigation as { navigate: (route: string) => void };

  return (
    <SafeAreaView testID={testID} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scrollRef}
        testID="timetable-scroll"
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
          {!isLoading && !isError ? (
            <Text variant="caption" tone="accent">
              {config.dayOrderCycleLength}-DAY CYCLE · {periodsPerDay} PERIODS
            </Text>
          ) : null}
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">{title}</Text>
          <Text variant="bodySmall" tone="secondary">
            Rotating Day-Order class schedule
          </Text>
        </VStack>

        {__DEV__ ? (
          <DevRoleSwitcher onOpenDesignSystem={() => nav.navigate('DesignSystem')} />
        ) : null}

        <WakingUpBanner testID="timetable-waking-up" />

        <SegmentedControl<TimetableViewMode>
          options={VIEW_OPTIONS}
          value={viewMode}
          onChange={setViewMode}
          testID="timetable-view-toggle"
        />

        {viewMode === 'day' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing[8] }}
            testID="timetable-day-pills"
          >
            {dayLabels.map((_, idx) => {
              const dayOrder = idx + 1;
              return (
                <DayOrderPill
                  key={dayOrder}
                  dayOrder={dayOrder}
                  cycleLength={config.dayOrderCycleLength}
                  isToday={dayOrder === todayDayOrder}
                  selected={dayOrder === selectedDayOrder}
                  onPress={() => setSelectedDayOrder(dayOrder)}
                  testID={`timetable-day-pill-${dayOrder}`}
                />
              );
            })}
          </ScrollView>
        ) : null}

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void refetch()}
          testID="timetable-offline"
        />

        {!isLoading && !isError && (isHoliday || !isWorkingDay) ? (
          <Banner
            testID="timetable-holiday-banner"
            tone="warning"
            title={isHoliday ? 'Academic holiday today' : 'Non-working day'}
            message={holidayReason ?? 'No scheduled live periods today.'}
          />
        ) : null}

        {isLoading ? (
          <TimetableSkeleton />
        ) : isError ? (
          <ErrorState
            testID="timetable-error"
            title="Could not load timetable"
            message={errorMessage}
            onRetry={() => void refetch()}
          />
        ) : isEmpty ? (
          <EmptyState
            testID="timetable-empty"
            icon="calendar"
            title="No timetable published"
            message="Your Day-Order classes will appear here once published."
            actionLabel="Refresh"
            onAction={() => void refetch()}
          />
        ) : viewMode === 'day' ? (
          <TimetableDayView
            dayOrder={selectedDayOrder}
            todayDayOrder={todayDayOrder}
            activePeriodNumber={activePeriodNumber}
            slots={selectedDaySlots}
            config={config}
          />
        ) : (
          <TimetableWeekView
            todayDayOrder={todayDayOrder}
            activePeriodNumber={activePeriodNumber}
            byDayOrder={byDayOrder}
            config={config}
            onSelectDay={(day) => {
              setSelectedDayOrder(day);
              setViewMode('day');
            }}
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
