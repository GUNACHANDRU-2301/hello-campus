import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface SectionHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly actionLabel?: string;
  readonly onActionPress?: () => void;
  readonly testID?: string;
}

/** Section heading with optional concise subtitle and right-aligned action link. */
export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onActionPress,
  testID,
}: SectionHeaderProps) {
  const { theme } = useTheme();
  const { spacing } = theme;

  return (
    <View testID={testID} style={[styles.row, { gap: spacing[12] }]}>
      <View style={styles.left}>
        <Text variant="h3" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodySmall" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          hitSlop={8}
          style={[styles.actionBtn, { minHeight: MIN_TOUCH_TARGET_DP, gap: spacing[4] }]}
        >
          <Text variant="label" tone="accent">
            {actionLabel}
          </Text>
          <Icon name="chevron-right" size="xs" tone="accent" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: {
    flex: 1,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
