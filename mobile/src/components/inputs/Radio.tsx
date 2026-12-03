import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { Text } from '../primitives/Text';

export interface RadioProps {
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly testID?: string;
}

/** Accessible 48dp+ radio option row. */
export function Radio({
  selected,
  onPress,
  label,
  description,
  disabled = false,
  testID,
}: RadioProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      style={[
        styles.row,
        {
          minHeight: MIN_TOUCH_TARGET_DP,
          gap: spacing[12],
          paddingVertical: spacing[8],
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.outer,
          {
            width: 22,
            height: 22,
            borderRadius: radii.pill,
            borderColor: selected ? colors.onAccent : colors.borderStrong,
            backgroundColor: selected ? colors.accent : colors.surface,
          },
        ]}
      >
        {selected ? (
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: radii.pill,
              backgroundColor: colors.onAccent,
            }}
          />
        ) : null}
      </View>
      <View style={styles.textWrap}>
        <Text variant="body">{label}</Text>
        {description ? (
          <Text variant="caption" tone="secondary">
            {description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export interface RadioGroupOption<T extends string = string> {
  readonly label: string;
  readonly value: T;
  readonly description?: string;
}

export interface RadioGroupProps<T extends string = string> {
  readonly value: T;
  readonly options: readonly RadioGroupOption<T>[];
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
}

export function RadioGroup<T extends string = string>({
  value,
  options,
  onChange,
  disabled = false,
}: RadioGroupProps<T>) {
  const { theme } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: theme.spacing[4] }}>
      {options.map((opt) => (
        <Radio
          key={opt.value}
          label={opt.label}
          description={opt.description}
          selected={opt.value === value}
          disabled={disabled}
          onPress={() => onChange(opt.value)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  outer: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
});
