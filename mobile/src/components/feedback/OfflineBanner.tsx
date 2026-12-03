import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface OfflineBannerProps {
  readonly visible?: boolean;
  readonly message?: string;
  readonly onRetry?: () => void;
  readonly testID?: string;
}

/** Persistent offline connectivity indicator banner. */
export function OfflineBanner({
  visible = true,
  message = 'You are offline. Showing cached campus data.',
  onRetry,
  testID,
}: OfflineBannerProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  if (!visible) return null;

  const warning = colors.semantic.warning;

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={[
        styles.bar,
        {
          backgroundColor: warning.bg,
          borderColor: warning.border,
          borderRadius: radii.lg,
          paddingHorizontal: spacing[16],
          paddingVertical: spacing[12],
          gap: spacing[8],
        },
      ]}
    >
      <Icon name="wifi-off" size="sm" color={warning.fg} />
      <Text variant="bodySmall" color={warning.fg} style={styles.text}>
        {message}
      </Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry connection"
          hitSlop={8}
        >
          <Text variant="label" color={warning.fg}>
            Retry
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  text: {
    flex: 1,
  },
});
