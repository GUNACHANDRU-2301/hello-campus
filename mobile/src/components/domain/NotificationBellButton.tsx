import React from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '../inputs/IconButton';
import { Badge } from '../primitives/Badge';

export interface NotificationBellButtonProps {
  readonly unreadCount?: number;
  readonly onPress: () => void;
  readonly testID?: string;
  readonly badgeTestID?: string;
}

/** Bell icon button displaying a compact unread badge when `unreadCount > 0`. */
export function NotificationBellButton({
  unreadCount = 0,
  onPress,
  testID,
  badgeTestID,
}: NotificationBellButtonProps) {
  return (
    <View style={styles.wrapper}>
      <IconButton
        icon="bell"
        accessibilityLabel={
          unreadCount > 0
            ? `Open announcements and notifications (${unreadCount} unread)`
            : 'Open announcements and notifications'
        }
        onPress={onPress}
        testID={testID}
      />
      {unreadCount > 0 ? (
        <View pointerEvents="none" style={styles.badge}>
          <Badge count={unreadCount} tone="accent" testID={badgeTestID} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
  },
});
