import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { Text } from '../primitives/Text';

export interface SegmentedOption<T extends string = string> {
  readonly label: string;
  readonly value: T;
}

export interface SegmentedControlProps<T extends string = string> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly testID?: string;
}

/** Pill-shaped segmented switch for theme mode, day/week view, or status filters. */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  testID,
}: SegmentedControlProps<T>) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
          borderRadius: radii.pill,
          padding: spacing[4],
          gap: spacing[4],
        },
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (!active) {
                triggerSelectionHaptic();
                onChange(opt.value);
              }
            }}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: active }}
            style={[
              styles.segment,
              {
                minHeight: MIN_TOUCH_TARGET_DP - 8,
                backgroundColor: active ? colors.accent : 'transparent',
                borderRadius: radii.pill,
                paddingHorizontal: spacing[12],
              },
            ]}
          >
            <Text
              variant="label"
              color={active ? colors.onAccent : colors.textSecondary}
              numberOfLines={1}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
