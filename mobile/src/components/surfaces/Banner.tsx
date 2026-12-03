import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

export interface BannerProps {
  readonly tone?: BannerTone;
  readonly title: string;
  readonly message?: string;
  readonly actionLabel?: string;
  readonly onActionPress?: () => void;
  readonly onDismiss?: () => void;
  readonly testID?: string;
}

const TONE_ICON: Record<BannerTone, IconName> = {
  info: 'info',
  success: 'check-circle-2',
  warning: 'alert-triangle',
  danger: 'alert-circle',
};

/** Contextual inline banner pairing semantic palette with icon and clear text. */
export function Banner({
  tone = 'info',
  title,
  message,
  actionLabel,
  onActionPress,
  onDismiss,
  testID,
}: BannerProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const pair = colors.semantic[tone];

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={[
        styles.container,
        {
          backgroundColor: pair.bg,
          borderColor: pair.border,
          borderRadius: radii.lg,
          padding: spacing[16],
          gap: spacing[12],
        },
      ]}
    >
      <Icon name={TONE_ICON[tone]} size="md" color={pair.fg} />
      <View style={[styles.body, { gap: spacing[4] }]}>
        <Text variant="label" color={pair.fg}>
          {title}
        </Text>
        {message ? (
          <Text variant="bodySmall" color={pair.fg}>
            {message}
          </Text>
        ) : null}
        {actionLabel && onActionPress ? (
          <Pressable
            onPress={onActionPress}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            hitSlop={8}
            style={{ alignSelf: 'flex-start', paddingTop: spacing[4] }}
          >
            <Text variant="label" color={pair.fg} style={{ textDecorationLine: 'underline' }}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {onDismiss ? (
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss banner"
          hitSlop={8}
          style={[
            styles.closeBtn,
            { minWidth: MIN_TOUCH_TARGET_DP, minHeight: MIN_TOUCH_TARGET_DP },
          ]}
        >
          <Icon name="x" size="sm" color={pair.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  body: {
    flex: 1,
  },
  closeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -10,
    marginRight: -10,
  },
});
