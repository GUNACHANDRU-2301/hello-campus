import React from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState, HStack, Icon, Tag, Text, TimetableSlot, VStack } from '../../components';
import type { TimetableBreakRule } from '../../config/campusRules';
import type { TimetableConfig, TimetableSlotItem } from '../../repositories/types';
import { useTheme } from '../../theme';
import { computeBreakDurationLabel, formatTimeRange12h } from '../shared/dateFormat';
import {
  findBreakAfterSlot,
  getClampedSlotSpan,
  getSlotEndPeriod,
  getSlotTimeRange,
  getTemporaryDefaultTimetableConfig,
  isPeriodInSlot,
  normalizeDaySlots,
} from './slotHelpers';

export interface TimetableDayViewProps {
  readonly dayOrder: number;
  readonly todayDayOrder: number;
  readonly activePeriodNumber: number | null;
  readonly slots: readonly TimetableSlotItem[];
  readonly config?: TimetableConfig;
  readonly breakRules?: readonly TimetableBreakRule[];
}

function BreakDividerCard({ rule }: { readonly rule: TimetableBreakRule }) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const durationText =
    computeBreakDurationLabel(rule.startTime, rule.endTime) || rule.durationLabel;
  const windowText = formatTimeRange12h(rule.startTime, rule.endTime, '–');

  return (
    <View
      testID={`timetable-break-after-${rule.afterPeriod}`}
      accessibilityLabel={`${rule.label}, ${durationText}`}
      style={[
        styles.breakCard,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
          borderRadius: radii.pill,
          paddingHorizontal: spacing[16],
          paddingVertical: spacing[8],
        },
      ]}
    >
      <HStack gap={8}>
        <Icon name="clock-3" size="xs" tone="secondary" />
        <Text variant="label" tone="secondary">
          {rule.label}
        </Text>
      </HStack>
      <Tag label={`${durationText} · ${windowText}`} tone="neutral" size="sm" />
    </View>
  );
}

/** Single Day-Order slot list driven by backend `TimetableConfig` (or temporary defaults). */
export function TimetableDayView({
  dayOrder,
  todayDayOrder,
  activePeriodNumber,
  slots,
  config = getTemporaryDefaultTimetableConfig(),
  breakRules,
}: TimetableDayViewProps) {
  const periodsPerDay =
    config.periods.length || getTemporaryDefaultTimetableConfig().periods.length;
  const activeBreaks = breakRules ?? config.breaks;
  const sortedSlots = normalizeDaySlots(slots, periodsPerDay);

  if (sortedSlots.length === 0) {
    return (
      <EmptyState
        testID="timetable-day-empty"
        icon="calendar"
        title={`No classes on Day ${dayOrder}`}
        message="This Day Order has no scheduled periods."
      />
    );
  }

  return (
    <VStack gap={12} testID="timetable-day-view">
      {sortedSlots.map((slot) => {
        const span = getClampedSlotSpan(slot, periodsPerDay);
        const endPeriod = getSlotEndPeriod(slot, periodsPerDay);
        const isCurrent =
          dayOrder === todayDayOrder && isPeriodInSlot(slot, activePeriodNumber, periodsPerDay);
        const breakAfter = findBreakAfterSlot(slot.periodNumber, endPeriod, activeBreaks);
        const { startTime, endTime } = getSlotTimeRange(slot, config);

        return (
          <React.Fragment key={slot.id}>
            <TimetableSlot
              testID={`timetable-slot-p${slot.periodNumber}`}
              periodNumber={slot.periodNumber}
              periodSpan={span}
              startTime={startTime}
              endTime={endTime}
              courseTitle={slot.subject ?? slot.courseTitle}
              room={slot.room}
              instructorOrBatch={
                slot.substitute
                  ? (slot.substituteFacultyName ?? slot.instructorName)
                  : (slot.batchOrSection ?? slot.instructorName)
              }
              facultyInitials={slot.facultyInitials}
              slotType={slot.slotType}
              isCurrent={isCurrent}
              isSubstitute={slot.substitute}
              isSubstituted={slot.substituted}
            />
            {breakAfter ? <BreakDividerCard rule={breakAfter} /> : null}
          </React.Fragment>
        );
      })}
    </VStack>
  );
}

const styles = StyleSheet.create({
  breakCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
});
