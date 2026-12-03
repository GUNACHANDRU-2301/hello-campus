import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CAMPUS_RULES, getDayOrderLabels } from '../../config/campusRules';
import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { Badge } from '../primitives/Badge';
import { Text } from '../primitives/Text';

export interface DayOrderPillProps {
  /** 1-based Day Order index (e.g. 1..6). */
  readonly dayOrder: number;
  /** Optional override for cycle length; defaults to CAMPUS_RULES.dayOrderCycleLength. */
  readonly cycleLength?: number;
  readonly isToday?: boolean;
  readonly selected?: boolean;
  readonly onPress?: () => void;
  readonly testID?: string;
}

/**
 * Dynamic Day Order pill supporting 5-day, 6-day, or any configured academic cycle.
 */
export function DayOrderPill({
  dayOrder,
  cycleLength = CAMPUS_RULES.dayOrderCycleLength,
  isToday = false,
  selected = false,
  onPress,
  testID,
}: DayOrderPillProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const labels = getDayOrderLabels(cycleLength);
  const label = labels[dayOrder - 1] ?? `Day ${dayOrder}`;

  const bg = selected ? colors.accent : isToday ? colors.brand.black : colors.surface;
  const fg = selected ? colors.onAccent : isToday ? colors.brand.lime : colors.textPrimary;
  const borderColor = selected ? colors.onAccent : isToday ? colors.brand.black : colors.border;

  const content = (
    <View
      style={[
        styles.pill,
        {
          minHeight: onPress ? MIN_TOUCH_TARGET_DP - 4 : 36,
          backgroundColor: bg,
          borderColor,
          borderRadius: radii.pill,
          paddingHorizontal: spacing[16],
          paddingVertical: spacing[8],
          gap: spacing[8],
        },
      ]}
    >
      {isToday && !selected ? <Badge dot tone="accent" /> : null}
      <Text variant="label" color={fg}>
        {label}
      </Text>
      {isToday ? (
        <Text variant="caption" color={selected ? colors.onAccent : colors.brand.offWhite}>
          TODAY
        </Text>
      ) : null}
    </View>
  );

  if (!onPress) {
    return (
      <View testID={testID} accessibilityLabel={`${label}${isToday ? ', today' : ''}`}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}${isToday ? ', today' : ''}`}
      accessibilityState={{ selected }}
      hitSlop={4}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
});
