import React from 'react';

import { Card, DayOrderPill, HStack, Tag, Text, VStack } from '../../components';
import { getDayOrderLabels } from '../../config/campusRules';
import type { TimetableConfig, TimetableSlotItem } from '../../repositories/types';
import { formatTimeRange12h } from '../shared/dateFormat';
import {
  formatPeriodRangeLabel,
  getClampedSlotSpan,
  getSlotTimeRange,
  getTemporaryDefaultTimetableConfig,
  isPeriodInSlot,
  normalizeDaySlots,
} from './slotHelpers';

export interface TimetableWeekViewProps {
  readonly todayDayOrder: number;
  readonly activePeriodNumber: number | null;
  readonly byDayOrder: Record<number, readonly TimetableSlotItem[]>;
  readonly config?: TimetableConfig;
  readonly onSelectDay: (dayOrder: number) => void;
}

/** Full Day-Order cycle overview allowing one-tap drill-down into any day. */
export function TimetableWeekView({
  todayDayOrder,
  activePeriodNumber,
  byDayOrder,
  config = getTemporaryDefaultTimetableConfig(),
  onSelectDay,
}: TimetableWeekViewProps) {
  const cycleLength = config.dayOrderCycleLength;
  const periodsPerDay =
    config.periods.length || getTemporaryDefaultTimetableConfig().periods.length;
  const labels = getDayOrderLabels(cycleLength);

  return (
    <VStack gap={12} testID="timetable-week-view">
      {labels.map((_, idx) => {
        const dayOrder = idx + 1;
        const daySlots = normalizeDaySlots(byDayOrder[dayOrder] ?? [], periodsPerDay);
        const totalPeriods = daySlots.reduce(
          (sum, s) => sum + getClampedSlotSpan(s, periodsPerDay),
          0
        );
        const isToday = dayOrder === todayDayOrder;

        return (
          <Card
            key={dayOrder}
            testID={`timetable-week-day-${dayOrder}`}
            variant={isToday ? 'elevated' : 'outlined'}
            padding={16}
            onPress={() => onSelectDay(dayOrder)}
            accessibilityLabel={`Day ${dayOrder}, ${totalPeriods} periods${isToday ? ', today' : ''}`}
          >
            <VStack gap={12}>
              <HStack justify="space-between">
                <DayOrderPill
                  dayOrder={dayOrder}
                  cycleLength={cycleLength}
                  isToday={isToday}
                  selected={isToday}
                />
                <Tag label={`${totalPeriods} periods`} tone="neutral" size="sm" />
              </HStack>

              {daySlots.length > 0 ? (
                <VStack gap={8}>
                  {daySlots.map((slot) => {
                    const isCurrent =
                      isToday && isPeriodInSlot(slot, activePeriodNumber, periodsPerDay);
                    const isFree = slot.slotType === 'free';
                    const initialsText =
                      slot.facultyInitials && slot.facultyInitials.length > 0
                        ? ` (${slot.facultyInitials.join(' · ')})`
                        : '';
                    const rangeLabel = formatPeriodRangeLabel(slot, periodsPerDay);
                    const summaryTitle = isFree
                      ? `${rangeLabel} · Free Hour`
                      : `${rangeLabel} · ${slot.subject ?? slot.courseTitle}${initialsText}${slot.substitute ? ' [Substitute]' : ''}`;
                    const { startTime, endTime } = getSlotTimeRange(slot, config);
                    return (
                      <HStack key={slot.id} justify="space-between" gap={8}>
                        <Text
                          variant="bodySmall"
                          tone={isCurrent ? 'accent' : isFree ? 'secondary' : 'primary'}
                          numberOfLines={1}
                          style={{ flex: 1 }}
                        >
                          {summaryTitle}
                        </Text>
                        <Text variant="caption" tone={isCurrent ? 'accent' : 'secondary'}>
                          {isCurrent ? 'Live' : formatTimeRange12h(startTime, endTime, '–')}
                        </Text>
                      </HStack>
                    );
                  })}
                </VStack>
              ) : (
                <Text variant="bodySmall" tone="secondary">
                  No classes scheduled
                </Text>
              )}
            </VStack>
          </Card>
        );
      })}
    </VStack>
  );
}
