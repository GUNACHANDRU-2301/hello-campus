import React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AnimatedEntrance,
  AnnouncementCard,
  AssignmentCard,
  AttendanceRing,
  Banner,
  Card,
  HStack,
  SectionHeader,
  Text,
  VStack,
} from '../../../components';
import { CAMPUS_RULES } from '../../../config/campusRules';
import type {
  EventItemModel,
  TimetableConfig,
  TimetableSlotItem,
} from '../../../repositories/types';
import { useTheme } from '../../../theme';
import { TodayEventsHomeSection } from '../../events/TodayEventsHomeSection';
import { formatShortMonthDay } from '../../shared/dateFormat';
import type { LiveScheduleSummary } from '../../timetable/liveSchedule';
import type { StudentHomePayload } from './devFixtures';
import { StudentHomeScheduleSection } from './StudentHomeScheduleSection';

export interface StudentHomeContentProps {
  readonly data: StudentHomePayload;
  readonly timetableConfig?: TimetableConfig;
  readonly visibleSlots: readonly TimetableSlotItem[];
  readonly nextClass: TimetableSlotItem | null;
  readonly liveSchedule: LiveScheduleSummary;
  readonly now?: Date;
  readonly onOpenTimetable: () => void;
  readonly onOpenAttendance: () => void;
  readonly onOpenAssignments: () => void;
  readonly onOpenAnnouncements: () => void;
  readonly onOpenEvents?: () => void;
  readonly onOpenEventDetails?: (event: EventItemModel) => void;
  readonly onRetryEvents?: () => void;
}

/** Presentational sections for Student Home driven purely by repository data and live IST clock. */
export function StudentHomeContent({
  data,
  timetableConfig,
  visibleSlots,
  nextClass,
  liveSchedule,
  now = new Date(),
  onOpenTimetable,
  onOpenAttendance,
  onOpenAssignments,
  onOpenAnnouncements,
  onOpenEvents,
  onOpenEventDetails,
  onRetryEvents,
}: StudentHomeContentProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const threshold = data.attendance.thresholdPercent ?? CAMPUS_RULES.lowAttendanceThresholdPercent;
  const lowSubjects = (data.attendance.subjects ?? []).filter((s) => s.percentage < threshold);

  return (
    <VStack gap={20} testID="student-home-content">
      <StudentHomeScheduleSection
        dayOrder={data.dayOrder}
        timetableConfig={timetableConfig}
        visibleSlots={visibleSlots}
        nextClass={nextClass}
        liveSchedule={liveSchedule}
        onOpenTimetable={onOpenTimetable}
      />

      {onOpenEvents ? (
        <AnimatedEntrance index={1}>
          <TodayEventsHomeSection
            events={data.todayEvents ?? []}
            now={now}
            errorMessage={data.todayEventsError ?? null}
            onRetry={onRetryEvents}
            onViewAll={onOpenEvents}
            onOpenEvent={(ev) => onOpenEventDetails?.(ev)}
            testIDPrefix="student-today-events"
          />
        </AnimatedEntrance>
      ) : null}

      <AnimatedEntrance index={2}>
        <VStack gap={8}>
          <SectionHeader
            title="Attendance"
            actionLabel="Breakdown"
            onActionPress={onOpenAttendance}
          />
          <Card
            testID="home-attendance-card"
            variant="elevated"
            padding={16}
            onPress={onOpenAttendance}
            accessibilityLabel={`Overall attendance ${Math.round(data.attendance.overallPercentage)} percent`}
          >
            <HStack gap={16}>
              <AttendanceRing
                percentage={data.attendance.overallPercentage}
                attended={data.attendance.totalAttended}
                total={data.attendance.totalConducted}
                thresholdPercent={threshold}
              />
              <VStack gap={8} style={styles.flex}>
                <Text variant="title">Overall Standing</Text>
                <Text variant="bodySmall" tone="secondary">
                  {data.attendance.totalAttended} of {data.attendance.totalConducted} classes
                  attended. Target is {threshold}%.
                </Text>
                {lowSubjects.length > 0 ? (
                  <View
                    style={{
                      backgroundColor: colors.semantic.danger.bg,
                      borderRadius: radii.md,
                      padding: spacing[8],
                    }}
                  >
                    <Text variant="caption" tone="danger">
                      {lowSubjects.length} course(s) below {threshold}%
                    </Text>
                  </View>
                ) : null}
              </VStack>
            </HStack>
          </Card>
        </VStack>
      </AnimatedEntrance>

      <AnimatedEntrance index={3}>
        <VStack gap={8}>
          <SectionHeader
            title="Upcoming Deadlines"
            actionLabel="All tasks"
            onActionPress={onOpenAssignments}
          />
          {data.assignments.length > 0 ? (
            <VStack gap={12}>
              {data.assignments.slice(0, 3).map((item) => (
                <AssignmentCard
                  key={item.id}
                  item={item}
                  dueLabel={`Due ${formatShortMonthDay(item.dueAtIso)}`}
                  onPress={onOpenAssignments}
                />
              ))}
            </VStack>
          ) : (
            <Banner
              tone="success"
              title="All caught up"
              message="No upcoming assignment deadlines."
            />
          )}
        </VStack>
      </AnimatedEntrance>

      <AnimatedEntrance index={4}>
        <VStack gap={8}>
          <SectionHeader
            title="Latest Announcements"
            actionLabel="View all"
            onActionPress={onOpenAnnouncements}
          />
          {data.announcements.length > 0 ? (
            <VStack gap={12}>
              {data.announcements.slice(0, 2).map((item) => (
                <AnnouncementCard
                  key={item.id}
                  item={item}
                  timeLabel={formatShortMonthDay(item.publishedAtIso, 'Recent')}
                  onPress={onOpenAnnouncements}
                />
              ))}
            </VStack>
          ) : (
            <Card variant="outlined" padding={16}>
              <Text variant="bodySmall" tone="secondary">
                No recent campus announcements.
              </Text>
            </Card>
          )}
        </VStack>
      </AnimatedEntrance>
    </VStack>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
