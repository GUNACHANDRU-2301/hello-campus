import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AttendanceStatus } from '../../repositories/types';
import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface AttendanceStatusToggleProps {
  readonly value: AttendanceStatus;
  readonly onChange: (next: AttendanceStatus) => void;
  readonly compact?: boolean;
  readonly disabled?: boolean;
  readonly testID?: string;
}

const STATUS_ORDER: readonly AttendanceStatus[] = ['present', 'absent', 'late', 'onDuty'];

/**
 * Accessible 4-state attendance toggle pairing color with icon + label cues.
 */
export function AttendanceStatusToggle({
  value,
  onChange,
  compact = false,
  disabled = false,
  testID,
}: AttendanceStatusToggleProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      style={[styles.row, { gap: spacing[8], opacity: disabled ? 0.55 : 1 }]}
    >
      {STATUS_ORDER.map((status) => {
        const meta = colors.attendance[status];
        const active = value === status;
        return (
          <Pressable
            key={status}
            disabled={disabled}
            onPress={() => {
              if (!active) {
                triggerSelectionHaptic();
                onChange(status);
              }
            }}
            accessibilityRole="radio"
            accessibilityLabel={meta.label}
            accessibilityState={{ checked: active, disabled }}
            style={[
              styles.pill,
              {
                minHeight: MIN_TOUCH_TARGET_DP - 4,
                backgroundColor: active ? meta.bg : colors.surface,
                borderColor: active ? meta.fg : colors.border,
                borderWidth: active ? 1.5 : 1,
                borderRadius: radii.pill,
                paddingHorizontal: compact ? spacing[8] : spacing[12],
                gap: spacing[4],
              },
            ]}
          >
            <Icon name={meta.iconName} size="xs" color={active ? meta.fg : colors.textSecondary} />
            <Text variant="caption" color={active ? meta.fg : colors.textSecondary}>
              {compact ? meta.shortLabel : meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
