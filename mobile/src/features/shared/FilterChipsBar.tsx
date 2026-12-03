import React from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { HStack, Text } from '../../components';
import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';

export interface FilterChipOption<T extends string = string> {
  readonly label: string;
  readonly value: T;
  readonly testID?: string;
}

export interface FilterChipsBarProps<T extends string = string> {
  readonly options: readonly FilterChipOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly testID?: string;
  readonly containerTestID?: string;
}

/**
 * Horizontally scrollable 48dp-tall filter chips with zero truncation at 360dp / 1.3x font scale.
 */
export function FilterChipsBar<T extends string = string>({
  options,
  value,
  onChange,
  testID,
  containerTestID,
}: FilterChipsBarProps<T>) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      testID={containerTestID ?? testID}
      accessibilityRole="tablist"
    >
      <HStack gap={8} testID={containerTestID ? testID : undefined}>
        {options.map((opt) => {
          const selected = opt.value === value;
          return (
            <Pressable
              key={opt.value}
              testID={opt.testID}
              onPress={() => onChange(opt.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={opt.label}
              style={[
                styles.pill,
                {
                  minHeight: MIN_TOUCH_TARGET_DP,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing[16],
                  backgroundColor: selected ? colors.accent : colors.surface,
                  borderColor: selected ? colors.onAccent : colors.border,
                },
              ]}
            >
              <Text variant="label" color={selected ? colors.onAccent : colors.textPrimary}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </HStack>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
