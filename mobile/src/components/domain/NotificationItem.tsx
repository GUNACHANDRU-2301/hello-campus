import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Badge } from '../primitives/Badge';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface NotificationItemProps {
  readonly title: string;
  readonly body: string;
  readonly timeLabel: string;
  readonly icon?: IconName;
  readonly isUnread?: boolean;
  readonly onPress?: () => void;
  readonly testID?: string;
}

/** Notification center item with unread lime dot and crisp hierarchy. */
export function NotificationItem({
  title,
  body,
  timeLabel,
  icon = 'bell',
  isUnread = false,
  onPress,
  testID,
}: NotificationItemProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${isUnread ? 'Unread: ' : ''}${title}. ${body}`}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: MIN_TOUCH_TARGET_DP,
          backgroundColor: pressed
            ? colors.surfaceMuted
            : isUnread
              ? colors.surface
              : 'transparent',
          borderColor: isUnread ? colors.border : 'transparent',
          borderWidth: 1,
          borderRadius: radii.lg,
          padding: spacing[12],
          gap: spacing[12],
        },
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          {
            width: spacing[40],
            height: spacing[40],
            borderRadius: radii.pill,
            backgroundColor: isUnread ? colors.accent : colors.surfaceMuted,
          },
        ]}
      >
        <Icon name={icon} size="sm" color={isUnread ? colors.onAccent : colors.textSecondary} />
      </View>

      <View style={[styles.content, { gap: spacing[4] }]}>
        <View style={styles.titleRow}>
          <Text variant="title" style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {isUnread ? <Badge dot tone="accent" /> : null}
        </View>
        <Text variant="bodySmall" tone="secondary" numberOfLines={2}>
          {body}
        </Text>
        <Text variant="caption" tone="disabled">
          {timeLabel}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
  },
});
