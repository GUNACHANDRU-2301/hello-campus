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
import type { TimetableSlotItem } from '../../../repositories/types';
import { useTheme } from '../../../theme';
import { formatShortMonthDay } from '../../shared/dateFormat';
import type { StudentHomePayload } from './devFixtures';
import { StudentHomeScheduleSection } from './StudentHomeScheduleSection';

export interface StudentHomeContentProps {
  readonly data: StudentHomePayload;
  readonly visibleSlots: readonly TimetableSlotItem[];
  readonly nextClass: TimetableSlotItem | null;
  readonly onOpenTimetable: () => void;
  readonly onOpenAttendance: () => void;
  readonly onOpenAssignments: () => void;
  readonly onOpenAnnouncements: () => void;
}

/** Presentational sections for Student Home driven purely by repository data and CAMPUS_RULES. */
export function StudentHomeContent({
  data,
  visibleSlots,
  nextClass,
  onOpenTimetable,
  onOpenAttendance,
  onOpenAssignments,
  onOpenAnnouncements,
}: StudentHomeContentProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const lowSubjects = data.attendance.subjects.filter(
    (s) => s.percentage < CAMPUS_RULES.lowAttendanceThresholdPercent
  );

  return (
    <VStack gap={20} testID="student-home-content">
      <StudentHomeScheduleSection
        dayOrder={data.dayOrder}
        visibleSlots={visibleSlots}
        nextClass={nextClass}
        onOpenTimetable={onOpenTimetable}
      />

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
                thresholdPercent={CAMPUS_RULES.lowAttendanceThresholdPercent}
              />
              <VStack gap={8} style={styles.flex}>
                <Text variant="title">Overall Standing</Text>
                <Text variant="bodySmall" tone="secondary">
                  {data.attendance.totalAttended} of {data.attendance.totalConducted} classes
                  attended. Target is {CAMPUS_RULES.lowAttendanceThresholdPercent}%.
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
                      {lowSubjects.length} course(s) below{' '}
                      {CAMPUS_RULES.lowAttendanceThresholdPercent}%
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
