import React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AnimatedEntrance,
  DayOrderPill,
  HStack,
  Icon,
  Logo,
  Tag,
  Text,
  VStack,
} from '../../components';
import { CAMPUS_RULES } from '../../config/campusRules';
import { useTheme } from '../../theme';

export interface OnboardingSlideData {
  readonly id: 'welcome' | 'timetable' | 'attendance';
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
}

export const ONBOARDING_SLIDES: readonly OnboardingSlideData[] = [
  {
    id: 'welcome',
    eyebrow: 'HELLO CAMPUS',
    title: 'Your Campus. Your World.',
    description:
      'Classes, attendance, assignments, and campus updates organized in one calm companion.',
  },
  {
    id: 'timetable',
    eyebrow: 'DAY-ORDER TIMETABLE',
    title: 'Never miss what is next.',
    description: `Follow your rotating ${CAMPUS_RULES.dayOrderCycleLength}-day schedule across ${CAMPUS_RULES.periodsPerDay} daily periods with live class highlights.`,
  },
  {
    id: 'attendance',
    eyebrow: 'ATTENDANCE & TASKS',
    title: `Stay above ${CAMPUS_RULES.lowAttendanceThresholdPercent}% effortlessly.`,
    description:
      'Spot low-attendance courses early, track upcoming due dates, and read priority notices.',
  },
];

export interface OnboardingSlideCardProps {
  readonly slide: OnboardingSlideData;
  readonly width: number;
}

/** Full-height onboarding slide with bold brand hero surface and crisp copy hierarchy. */
export function OnboardingSlideCard({ slide, width }: OnboardingSlideCardProps) {
  const { theme, isDark } = useTheme();
  const { colors, radii, spacing } = theme;
  const isLimeHero = slide.id === 'timetable';

  return (
    <View
      style={[
        styles.page,
        {
          width,
          paddingHorizontal: spacing[20],
          paddingTop: spacing[12],
          paddingBottom: spacing[16],
          gap: spacing[20],
        },
      ]}
    >
      <View
        style={[
          styles.heroPanel,
          {
            backgroundColor: isLimeHero ? colors.brand.lime : colors.brand.black,
            borderRadius: radii.xl,
            borderColor: isDark && !isLimeHero ? colors.border : 'transparent',
            borderWidth: isDark && !isLimeHero ? 1 : 0,
            padding: spacing[24],
          },
        ]}
      >
        {slide.id === 'welcome' ? (
          <VStack gap={16} align="center">
            <Logo variant="mark" tone="lime" surfaceTone="dark" size={88} />
            <Tag label="Single-Campus Companion" tone="lime" />
          </VStack>
        ) : null}

        {slide.id === 'timetable' ? (
          <VStack gap={16} align="center">
            <HStack gap={8} wrap="wrap" justify="center">
              <DayOrderPill dayOrder={1} isToday selected />
              <DayOrderPill dayOrder={2} />
            </HStack>
            <Tag
              label={`${CAMPUS_RULES.dayOrderCycleLength}-Day Cycle · ${CAMPUS_RULES.periodsPerDay} Periods`}
              tone="dark"
              icon="calendar"
            />
          </VStack>
        ) : null}

        {slide.id === 'attendance' ? (
          <VStack gap={16} align="center">
            <View
              style={[
                styles.metricBadge,
                {
                  backgroundColor: colors.accent,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing[24],
                  paddingVertical: spacing[12],
                },
              ]}
            >
              <HStack gap={8}>
                <Icon name="check-circle-2" size="md" color={colors.onAccent} />
                <Text variant="h2" color={colors.onAccent}>
                  {CAMPUS_RULES.lowAttendanceThresholdPercent}%+ Target
                </Text>
              </HStack>
            </View>
            <Tag label="Clear status cues & deadlines" tone="lime" icon="sparkles" />
          </VStack>
        ) : null}
      </View>

      <AnimatedEntrance index={1}>
        <VStack gap={8}>
          <Text variant="label" tone="accent">
            {slide.eyebrow}
          </Text>
          <Text variant={slide.id === 'welcome' ? 'display' : 'h1'}>{slide.title}</Text>
          <Text variant="body" tone="secondary">
            {slide.description}
          </Text>
        </VStack>
      </AnimatedEntrance>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: 'space-between',
  },
  heroPanel: {
    flex: 1,
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricBadge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
