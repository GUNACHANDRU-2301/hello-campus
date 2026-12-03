import React from 'react';
import { Pressable, StyleSheet, TextInput as RNTextInput, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';

export interface SearchBarProps {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly placeholder?: string;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

/** Pill-shaped search input with inline clear button. */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search...',
  accessibilityLabel = 'Search',
  testID,
}: SearchBarProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing, typography } = theme;

  return (
    <View
      style={[
        styles.container,
        {
          minHeight: MIN_TOUCH_TARGET_DP,
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
          borderRadius: radii.pill,
          paddingHorizontal: spacing[16],
          gap: spacing[8],
        },
      ]}
    >
      <Icon name="search" size="sm" tone="secondary" />
      <RNTextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textDisabled}
        accessibilityLabel={accessibilityLabel}
        returnKeyType="search"
        style={[styles.input, typography.body, { color: colors.textPrimary }]}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={8}
          style={[
            styles.clearBtn,
            { minWidth: MIN_TOUCH_TARGET_DP, minHeight: MIN_TOUCH_TARGET_DP },
          ]}
        >
          <Icon name="x" size="sm" tone="secondary" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
  clearBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -12,
  },
});
