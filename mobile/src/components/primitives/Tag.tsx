import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type TagTone = 'neutral' | 'lime' | 'dark' | 'success' | 'warning' | 'danger' | 'info';

export interface TagProps {
  readonly label: string;
  readonly tone?: TagTone;
  readonly icon?: IconName;
  readonly size?: 'sm' | 'md';
  readonly testID?: string;
}

/** Non-interactive status or metadata pill pairing semantic color with icon/label cues. */
export function Tag({ label, tone = 'neutral', icon, size = 'md', testID }: TagProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  const toneMap: Record<TagTone, { bg: string; fg: string; border: string }> = {
    neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary, border: colors.border },
    lime: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
    dark: { bg: colors.brand.black, fg: colors.brand.offWhite, border: colors.brand.black },
    success: colors.semantic.success,
    warning: colors.semantic.warning,
    danger: colors.semantic.danger,
    info: colors.semantic.info,
  };

  const pair = toneMap[tone];

  return (
    <View
      testID={testID}
      style={[
        styles.tag,
        {
          backgroundColor: pair.bg,
          borderColor: pair.border,
          borderRadius: radii.pill,
          paddingHorizontal: size === 'sm' ? spacing[8] : spacing[12],
          paddingVertical: spacing[4],
          gap: spacing[4],
        },
      ]}
    >
      {icon ? <Icon name={icon} size="xs" color={pair.fg} /> : null}
      <Text variant={size === 'sm' ? 'caption' : 'label'} color={pair.fg}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
});
