import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import {
  AnimatedEntrance,
  Card,
  DayOrderPill,
  HStack,
  SectionHeader,
  Tag,
  Text,
  VStack,
} from '../../../components';
import { CAMPUS_RULES, getDayOrderLabels } from '../../../config/campusRules';
import type { DayOrderIndex, TimetableSlotItem } from '../../../repositories/types';
import { useTheme } from '../../../theme';
import { formatTime12h, formatTimeRange12h } from '../../shared/dateFormat';

export interface StudentHomeScheduleSectionProps {
  readonly dayOrder: DayOrderIndex;
  readonly visibleSlots: readonly TimetableSlotItem[];
  readonly nextClass: TimetableSlotItem | null;
  readonly onOpenTimetable: () => void;
}

/**
 * Dynamic Day Order strip, high-contrast Next Class hero card, and calm Today's Periods strip
 * driven by CAMPUS_RULES.dayOrderCycleLength and CAMPUS_RULES.periodsPerDay.
 */
export function StudentHomeScheduleSection({
  dayOrder,
  visibleSlots,
  nextClass,
  onOpenTimetable,
}: StudentHomeScheduleSectionProps) {
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const dayLabels = getDayOrderLabels(CAMPUS_RULES.dayOrderCycleLength);

  return (
    <VStack gap={20}>
      <AnimatedEntrance index={0}>
        <VStack gap={8}>
          <SectionHeader
            title="Today's Schedule"
            subtitle={`${CAMPUS_RULES.dayOrderCycleLength}-day cycle · ${CAMPUS_RULES.periodsPerDay} periods`}
            actionLabel="Full timetable"
            onActionPress={onOpenTimetable}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing[8] }}
          >
            {dayLabels.map((_, idx) => {
              const dayIndex = idx + 1;
              const isToday = dayIndex === dayOrder;
              return (
                <DayOrderPill
                  key={dayIndex}
                  dayOrder={dayIndex}
                  cycleLength={CAMPUS_RULES.dayOrderCycleLength}
                  isToday={isToday}
                  selected={isToday}
                  onPress={onOpenTimetable}
                  testID={`home-day-pill-${dayIndex}`}
                />
              );
            })}
          </ScrollView>
        </VStack>
      </AnimatedEntrance>

      <AnimatedEntrance index={1}>
        <VStack gap={8}>
          <SectionHeader title="Next Class" />
          {nextClass ? (
            <Card
              testID="home-next-class-card"
              variant="darkAccent"
              padding={20}
              onPress={onOpenTimetable}
              accessibilityLabel={`Next class Period ${nextClass.periodNumber}, ${nextClass.subject ?? nextClass.courseTitle}, ${formatTimeRange12h(nextClass.startTime, nextClass.endTime)}, ${nextClass.room}`}
            >
              <VStack gap={12}>
                <HStack justify="space-between" wrap="wrap" gap={8}>
                  <Tag
                    label={`NEXT CLASS · P${nextClass.periodNumber}`}
                    tone="lime"
                    icon="clock-3"
                    size="sm"
                  />
                  <Text variant="caption" color={colors.brand.offWhite}>
                    {nextClass.room}
                  </Text>
                </HStack>

                <Text variant="display" color={colors.brand.lime}>
                  {formatTimeRange12h(nextClass.startTime, nextClass.endTime, '–')}
                </Text>

                <VStack gap={4}>
                  <Text variant="h2" color={colors.brand.offWhite} numberOfLines={2}>
                    {nextClass.subject ?? nextClass.courseTitle}
                  </Text>
                  {nextClass.instructorName ? (
                    <Text variant="bodySmall" color={colors.brand.offWhite}>
                      {nextClass.instructorName}
                    </Text>
                  ) : null}
                </VStack>
              </VStack>
            </Card>
          ) : (
            <Card variant="outlined" padding={16}>
              <Text variant="bodySmall" tone="secondary">
                No remaining classes scheduled for today.
              </Text>
            </Card>
          )}
        </VStack>
      </AnimatedEntrance>

      {visibleSlots.length > 0 ? (
        <AnimatedEntrance index={2}>
          <VStack gap={8}>
            <SectionHeader title="Today's Periods" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing[12] }}
              testID="home-timetable-strip"
            >
              {visibleSlots.map((slot) => {
                const isNext = slot.id === nextClass?.id;
                return (
                  <Card
                    key={slot.id}
                    variant={isNext ? 'elevated' : 'outlined'}
                    padding={12}
                    onPress={onOpenTimetable}
                    accessibilityLabel={`Period ${slot.periodNumber}: ${slot.subject ?? slot.courseTitle} at ${formatTime12h(slot.startTime)}`}
                    style={styles.stripCard}
                  >
                    <VStack gap={4}>
                      <Tag
                        label={`P${slot.periodNumber} · ${formatTime12h(slot.startTime)}`}
                        tone={isNext ? 'lime' : 'neutral'}
                        size="sm"
                      />
                      <Text variant="title" numberOfLines={1}>
                        {slot.subject ?? slot.courseTitle}
                      </Text>
                      <Text variant="caption" tone="secondary" numberOfLines={1}>
                        {slot.room}
                      </Text>
                    </VStack>
                  </Card>
                );
              })}
            </ScrollView>
          </VStack>
        </AnimatedEntrance>
      ) : null}
    </VStack>
  );
}

const styles = StyleSheet.create({
  stripCard: {
    width: 140,
  },
});
