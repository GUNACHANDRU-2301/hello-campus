import React from 'react';
import { ScrollView } from 'react-native';

import {
  AnimatedEntrance,
  AnnouncementCard,
  Banner,
  Button,
  Card,
  DayOrderPill,
  HStack,
  ListItem,
  SectionHeader,
  StatTile,
  Tag,
  Text,
  TimetableSlot,
  VStack,
} from '../../../components';
import { CAMPUS_RULES, getDayOrderLabels } from '../../../config/campusRules';
import type { TimetableSlotItem } from '../../../repositories/types';
import { useTheme } from '../../../theme';
import { formatShortMonthDay, formatTimeRange12h } from '../../shared/dateFormat';
import type { FacultyHomePayload } from './devFixtures';

export interface FacultyHomeContentProps {
  readonly data: FacultyHomePayload;
  readonly visibleClasses: readonly TimetableSlotItem[];
  readonly activeClass: TimetableSlotItem | null;
  readonly totalPendingSubmissions: number;
  readonly onMarkAttendance: () => void;
  readonly onOpenClasses: () => void;
  readonly onOpenAssignments: () => void;
  readonly onOpenAnnouncements: () => void;
}

/** Presentational sections for Faculty Home driven by repository data and CAMPUS_RULES. */
export function FacultyHomeContent({
  data,
  visibleClasses,
  activeClass,
  totalPendingSubmissions,
  onMarkAttendance,
  onOpenClasses,
  onOpenAssignments,
  onOpenAnnouncements,
}: FacultyHomeContentProps) {
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const dayLabels = getDayOrderLabels(CAMPUS_RULES.dayOrderCycleLength);

  return (
    <VStack gap={20} testID="faculty-home-content">
      {/* Dynamic Day Order strip */}
      <VStack gap={8}>
        <SectionHeader
          title="Teaching Day"
          subtitle={`${CAMPUS_RULES.dayOrderCycleLength}-day cycle · ${CAMPUS_RULES.periodsPerDay} periods`}
          actionLabel="All classes"
          onActionPress={onOpenClasses}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing[8] }}
        >
          {dayLabels.map((_, idx) => {
            const dayIndex = idx + 1;
            const isToday = dayIndex === data.dayOrder;
            return (
              <DayOrderPill
                key={dayIndex}
                dayOrder={dayIndex}
                cycleLength={CAMPUS_RULES.dayOrderCycleLength}
                isToday={isToday}
                selected={isToday}
                onPress={onOpenClasses}
                testID={`faculty-day-pill-${dayIndex}`}
              />
            );
          })}
        </ScrollView>
      </VStack>

      {/* Quick Mark Attendance Action Hero Card */}
      <AnimatedEntrance index={1}>
        <Card variant="darkAccent" padding={20} testID="faculty-quick-attendance-card">
          <VStack gap={12}>
            <HStack justify="space-between" wrap="wrap" gap={8}>
              <Tag label="QUICK ROLL CALL" tone="lime" icon="users" size="sm" />
              <Text variant="caption" color={colors.brand.offWhite}>
                {CAMPUS_RULES.attendanceEditWindowHours}h edit window
              </Text>
            </HStack>

            <Text variant="display" color={colors.brand.lime}>
              {activeClass
                ? formatTimeRange12h(activeClass.startTime, activeClass.endTime, '–')
                : 'Roll Call'}
            </Text>

            <VStack gap={4}>
              <Text variant="h2" color={colors.brand.offWhite}>
                {activeClass
                  ? `${activeClass.courseCode} · ${activeClass.courseTitle}`
                  : 'Mark Attendance'}
              </Text>
              <Text variant="bodySmall" color={colors.brand.offWhite}>
                {activeClass
                  ? `Period ${activeClass.periodNumber} · ${activeClass.room}${activeClass.batchOrSection ? ` · ${activeClass.batchOrSection}` : ''}`
                  : 'Open roll call for your scheduled class sessions'}
              </Text>
            </VStack>

            <Button
              testID="faculty-mark-attendance-cta"
              label="Mark attendance"
              variant="primary"
              size="lg"
              fullWidth
              leftIcon="check-circle-2"
              onPress={onMarkAttendance}
            />
          </VStack>
        </Card>
      </AnimatedEntrance>

      {/* Summary Tiles */}
      <AnimatedEntrance index={2}>
        <HStack gap={12} wrap="wrap">
          <StatTile
            label="TODAY CLASSES"
            value={`${visibleClasses.length}`}
            hint={`Max ${CAMPUS_RULES.periodsPerDay} periods`}
            icon="book-open"
          />
          <StatTile
            label="PENDING REVIEWS"
            value={`${totalPendingSubmissions}`}
            hint={`${data.pendingReviews.length} task(s)`}
            icon="clipboard-list"
          />
        </HStack>
      </AnimatedEntrance>

      {/* Today's Classes */}
      <VStack gap={8}>
        <SectionHeader
          title="Today's Classes"
          actionLabel="Schedule"
          onActionPress={onOpenClasses}
        />
        {visibleClasses.length > 0 ? (
          <VStack gap={12}>
            {visibleClasses.map((slot, index) => (
              <TimetableSlot
                key={slot.id}
                periodNumber={slot.periodNumber}
                startTime={slot.startTime}
                endTime={slot.endTime}
                courseCode={slot.courseCode}
                courseTitle={slot.courseTitle}
                room={slot.room}
                instructorOrBatch={slot.batchOrSection}
                isCurrent={index === 0}
                onPress={onMarkAttendance}
              />
            ))}
          </VStack>
        ) : (
          <Card variant="outlined" padding={16}>
            <Text variant="bodySmall" tone="secondary">
              No teaching sessions scheduled for today.
            </Text>
          </Card>
        )}
      </VStack>

      {/* Pending Submissions */}
      <VStack gap={8}>
        <SectionHeader
          title="Pending Submissions"
          actionLabel="Review all"
          onActionPress={onOpenAssignments}
        />
        {data.pendingReviews.length > 0 ? (
          <Card variant="elevated" padding={12}>
            <VStack gap={4}>
              {data.pendingReviews.map((review) => (
                <ListItem
                  key={review.assignmentId}
                  leadingIcon="clipboard-list"
                  title={review.title}
                  subtitle={`${review.courseCode} · Due ${formatShortMonthDay(review.dueAtIso)} · ${review.pendingCount}/${review.totalCount} ungraded`}
                  trailing={<Tag label={`${review.pendingCount} due`} tone="warning" size="sm" />}
                  showChevron
                  onPress={onOpenAssignments}
                />
              ))}
            </VStack>
          </Card>
        ) : (
          <Banner tone="success" title="All graded" message="No pending assignment reviews." />
        )}
      </VStack>

      {/* Announcements */}
      <VStack gap={8}>
        <SectionHeader
          title="Announcements"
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
              No recent announcements.
            </Text>
          </Card>
        )}
      </VStack>
    </VStack>
  );
}
