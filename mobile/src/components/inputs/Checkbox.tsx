import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface CheckboxProps {
  readonly checked: boolean;
  readonly onChange: (next: boolean) => void;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly testID?: string;
}

/** Accessible 48dp+ checkbox row with lime active fill and black check mark. */
export function Checkbox({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  testID,
}: CheckboxProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        triggerSelectionHaptic();
        onChange(!checked);
      }}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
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
          styles.box,
          {
            width: 22,
            height: 22,
            borderRadius: radii.sm,
            backgroundColor: checked ? colors.accent : colors.surface,
            borderColor: checked ? colors.onAccent : colors.borderStrong,
          },
        ]}
      >
        {checked ? <Icon name="check" size="xs" color={colors.onAccent} strokeWidth={2.5} /> : null}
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

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  box: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
});
