import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { Text } from './Text';

export type BadgeTone = 'accent' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps {
  readonly count?: number;
  readonly maxCount?: number;
  readonly dot?: boolean;
  readonly tone?: BadgeTone;
  readonly testID?: string;
}

/** Compact count pill or unread status dot. */
export function Badge({ count, maxCount = 99, dot = false, tone = 'accent', testID }: BadgeProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  const palette: Record<BadgeTone, { bg: string; fg: string }> = {
    accent: { bg: colors.accent, fg: colors.onAccent },
    neutral: { bg: colors.surfaceMuted, fg: colors.textPrimary },
    success: colors.semantic.success,
    warning: colors.semantic.warning,
    danger: colors.semantic.danger,
    info: colors.semantic.info,
  };

  const pair = palette[tone];

  if (dot) {
    return (
      <View
        testID={testID}
        accessibilityLabel="Unread indicator"
        style={{
          width: spacing[8],
          height: spacing[8],
          borderRadius: radii.pill,
          backgroundColor: pair.bg,
          borderWidth: 1,
          borderColor: tone === 'accent' ? colors.onAccent : pair.fg,
        }}
      />
    );
  }

  const display = count === undefined ? '' : count > maxCount ? `${maxCount}+` : `${count}`;

  return (
    <View
      testID={testID}
      style={[
        styles.pill,
        {
          backgroundColor: pair.bg,
          borderRadius: radii.pill,
          paddingHorizontal: spacing[8],
          minWidth: spacing[20],
          height: spacing[20],
        },
      ]}
    >
      <Text variant="caption" color={pair.fg}>
        {display}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
