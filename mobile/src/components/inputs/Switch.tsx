import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { Text } from '../primitives/Text';

export interface SwitchProps {
  readonly value: boolean;
  readonly onValueChange: (next: boolean) => void;
  readonly label?: string;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

/** Pill toggle switch with lime active track and 48dp accessible hit row. */
export function Switch({
  value,
  onValueChange,
  label,
  description,
  disabled = false,
  accessibilityLabel,
  testID,
}: SwitchProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        triggerSelectionHaptic();
        onValueChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? label ?? 'Toggle'}
      accessibilityState={{ checked: value, disabled }}
      style={[
        styles.row,
        {
          minHeight: MIN_TOUCH_TARGET_DP,
          gap: spacing[12],
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {label ? (
        <View style={styles.textCol}>
          <Text variant="title">{label}</Text>
          {description ? (
            <Text variant="bodySmall" tone="secondary">
              {description}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.track,
          {
            width: 50,
            height: 30,
            borderRadius: radii.pill,
            padding: 3,
            backgroundColor: value ? colors.accent : colors.surfaceMuted,
            borderColor: value ? colors.onAccent : colors.borderStrong,
            alignItems: value ? 'flex-end' : 'flex-start',
          },
        ]}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: radii.pill,
            backgroundColor: value ? colors.onAccent : colors.textSecondary,
          }}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textCol: {
    flex: 1,
  },
  track: {
    justifyContent: 'center',
    borderWidth: 1,
  },
});
