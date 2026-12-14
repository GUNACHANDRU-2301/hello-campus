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
import type {
  DayOrderIndex,
  TimetableConfig,
  TimetableSlotItem,
} from '../../../repositories/types';
import { useTheme } from '../../../theme';
import {
  computeBreakDurationLabel,
  formatTime12h,
  formatTimeRange12h,
} from '../../shared/dateFormat';
import { type LiveScheduleSummary, type SlotLiveStatus } from '../../timetable/liveSchedule';
import { getSlotTimeRange, getTemporaryDefaultTimetableConfig } from '../../timetable/slotHelpers';

export interface StudentHomeScheduleSectionProps {
  readonly dayOrder: DayOrderIndex;
  readonly timetableConfig?: TimetableConfig;
  readonly visibleSlots: readonly TimetableSlotItem[];
  readonly nextClass: TimetableSlotItem | null;
  readonly liveSchedule: LiveScheduleSummary;
  readonly onOpenTimetable: () => void;
}

function getHeroTagTone(status: LiveScheduleSummary['status']) {
  if (status === 'LIVE' || status === 'UPCOMING') return 'lime' as const;
  if (status === 'BREAK' || status === 'FREE_PERIOD' || status === 'HOLIDAY') {
    return 'warning' as const;
  }
  return 'neutral' as const;
}

function getStripStateTag(state: SlotLiveStatus): { readonly label: string; readonly tone: 'lime' | 'info' | 'neutral' } {
  if (state === 'LIVE') return { label: 'LIVE', tone: 'lime' };
  if (state === 'FREE_PERIOD') return { label: 'FREE', tone: 'info' };
  if (state === 'COMPLETED') return { label: 'COMPLETED', tone: 'neutral' };
  return { label: 'UPCOMING', tone: 'neutral' };
}

/** Dynamic Day Order strip, real-time IST Live/Next Class hero card, and periods strip. */
export function StudentHomeScheduleSection({
  dayOrder,
  timetableConfig,
  visibleSlots,
  nextClass,
  liveSchedule,
  onOpenTimetable,
}: StudentHomeScheduleSectionProps) {
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const effectiveConfig = timetableConfig ?? getTemporaryDefaultTimetableConfig();
  const cycleLength = effectiveConfig.dayOrderCycleLength || CAMPUS_RULES.dayOrderCycleLength;
  const periodsPerDay = effectiveConfig.periods.length || CAMPUS_RULES.periodsPerDay;
  const dayLabels = getDayOrderLabels(cycleLength);

  const heroSlot = liveSchedule.currentSlot ?? liveSchedule.nextSlot ?? nextClass;
  const heroRange = heroSlot ? getSlotTimeRange(heroSlot, effectiveConfig) : null;
  const activeBreak = liveSchedule.activeBreak;
  const nextRange = liveSchedule.nextSlot
    ? getSlotTimeRange(liveSchedule.nextSlot, effectiveConfig)
    : null;

  const isPeriodHero =
    (liveSchedule.status === 'LIVE' || liveSchedule.status === 'UPCOMING') && Boolean(heroSlot);
  const isBreakHero = liveSchedule.status === 'BREAK' && Boolean(activeBreak);
  const isFreeHero = liveSchedule.status === 'FREE_PERIOD';

  const heroDisplayTime = isPeriodHero && heroRange
    ? formatTimeRange12h(heroRange.startTime, heroRange.endTime, '–')
    : isBreakHero && activeBreak
      ? formatTimeRange12h(activeBreak.startTime, activeBreak.endTime, '–')
      : isFreeHero && heroRange
        ? formatTimeRange12h(heroRange.startTime, heroRange.endTime, '–')
        : 'No Live Class';

  const heroRightMeta = isPeriodHero && heroSlot
    ? heroSlot.room
    : isBreakHero && activeBreak
      ? computeBreakDurationLabel(activeBreak.startTime, activeBreak.endTime) ||
        activeBreak.durationLabel
      : isFreeHero && heroSlot
        ? heroSlot.room
        : '';

  const heroTitle = isPeriodHero && heroSlot
    ? (heroSlot.subject ?? heroSlot.courseTitle)
    : liveSchedule.status === 'COMPLETED'
      ? 'All classes completed'
      : liveSchedule.status === 'HOLIDAY'
        ? 'Academic holiday'
        : liveSchedule.status === 'NO_CLASSES'
          ? 'No scheduled classes'
          : liveSchedule.headline;

  const heroDetail = isPeriodHero && heroSlot
    ? heroSlot.substitute
      ? `Substitute: ${heroSlot.substituteFacultyName ?? heroSlot.instructorName ?? 'Assigned faculty'}`
      : heroSlot.instructorName
    : liveSchedule.nextSlot && nextRange
      ? `Next class: ${liveSchedule.nextSlot.subject ?? liveSchedule.nextSlot.courseTitle} · ${formatTime12h(nextRange.startTime)}`
      : liveSchedule.subtitle;

  return (
    <VStack gap={20}>
      <AnimatedEntrance index={0}>
        <VStack gap={8}>
          <SectionHeader
            title="Today's Schedule"
            subtitle={`${cycleLength}-day cycle · ${periodsPerDay} periods`}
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
                  cycleLength={cycleLength}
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
          <SectionHeader title={liveSchedule.status === 'LIVE' ? 'Live Class' : 'Next Class'} />
          <Card
            testID="home-next-class-card"
            variant="darkAccent"
            padding={20}
            onPress={onOpenTimetable}
            accessibilityLabel={`${liveSchedule.badgeLabel}, ${heroTitle}, ${heroDisplayTime}`}
          >
            <VStack gap={12}>
              <HStack justify="space-between" wrap="wrap" gap={8}>
                <HStack gap={8} wrap="wrap">
                  <Tag
                    testID="home-live-status-tag"
                    label={liveSchedule.badgeLabel}
                    tone={getHeroTagTone(liveSchedule.status)}
                    icon="clock-3"
                    size="sm"
                  />
                  {isPeriodHero && heroSlot?.substitute ? (
                    <Tag label="Substitute" tone="info" size="sm" />
                  ) : null}
                </HStack>
                {heroRightMeta ? (
                  <Text variant="caption" color={colors.brand.offWhite}>
                    {heroRightMeta}
                  </Text>
                ) : null}
              </HStack>

              <Text variant="display" color={colors.brand.lime}>
                {heroDisplayTime}
              </Text>

              <VStack gap={4}>
                <Text variant="h2" color={colors.brand.offWhite} numberOfLines={2}>
                  {heroTitle}
                </Text>
                {heroDetail ? (
                  <Text variant="bodySmall" color={colors.brand.offWhite}>
                    {heroDetail}
                  </Text>
                ) : null}
                {liveSchedule.status === 'LIVE' && liveSchedule.nextSlot && nextRange ? (
                  <Text variant="caption" color={colors.brand.offWhite}>
                    {`Up next: ${liveSchedule.nextSlot.subject ?? liveSchedule.nextSlot.courseTitle} · ${formatTime12h(nextRange.startTime)}`}
                  </Text>
                ) : null}
              </VStack>
            </VStack>
          </Card>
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
                const slotState = liveSchedule.slotStatesById[slot.id] ?? 'UPCOMING';
                const isLive = slotState === 'LIVE';
                const stateTag = getStripStateTag(slotState);
                const slotRange = getSlotTimeRange(slot, effectiveConfig);
                return (
                  <Card
                    key={slot.id}
                    testID={`home-strip-slot-${slot.id}`}
                    variant={isLive ? 'elevated' : 'outlined'}
                    padding={12}
                    onPress={onOpenTimetable}
                    accessibilityLabel={`Period ${slot.periodNumber}: ${slot.subject ?? slot.courseTitle} at ${formatTime12h(slotRange.startTime)}, ${stateTag.label}`}
                    style={styles.stripCard}
                  >
                    <VStack gap={4}>
                      <HStack justify="space-between" gap={4}>
                        <Tag
                          label={`P${slot.periodNumber} · ${formatTime12h(slotRange.startTime)}`}
                          tone={isLive ? 'lime' : 'neutral'}
                          size="sm"
                        />
                        <Tag label={stateTag.label} tone={stateTag.tone} size="sm" />
                      </HStack>
                      <Text variant="title" numberOfLines={1}>
                        {slot.slotType === 'free'
                          ? 'Free Period'
                          : (slot.subject ?? slot.courseTitle)}
                      </Text>
                      <Text variant="caption" tone="secondary" numberOfLines={1}>
                        {slot.substitute
                          ? `Sub: ${slot.substituteFacultyName ?? slot.room}`
                          : slot.room}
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
    width: 164,
  },
});
