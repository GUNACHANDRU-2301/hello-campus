import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface ListItemProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly leadingIcon?: IconName;
  readonly leadingBgColor?: string;
  readonly leadingIconColor?: string;
  readonly leading?: React.ReactNode;
  readonly trailing?: React.ReactNode;
  readonly showChevron?: boolean;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly testID?: string;
}

/** Standard touch-friendly list row with 48dp+ min height and optional chevron. */
export function ListItem({
  title,
  subtitle,
  leadingIcon,
  leadingBgColor,
  leadingIconColor,
  leading,
  trailing,
  showChevron = false,
  onPress,
  disabled = false,
  testID,
}: ListItemProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  const content = (
    <View
      style={[
        styles.row,
        {
          minHeight: MIN_TOUCH_TARGET_DP,
          paddingVertical: spacing[12],
          paddingHorizontal: spacing[16],
          gap: spacing[12],
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {leading ? (
        leading
      ) : leadingIcon ? (
        <View
          style={[
            styles.iconWrap,
            {
              width: spacing[40],
              height: spacing[40],
              borderRadius: radii.md,
              backgroundColor: leadingBgColor ?? colors.surfaceMuted,
            },
          ]}
        >
          <Icon name={leadingIcon} size="md" color={leadingIconColor ?? colors.textPrimary} />
        </View>
      ) : null}

      <View style={styles.textCol}>
        <Text variant="title" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodySmall" tone="secondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {trailing}
      {showChevron ? <Icon name="chevron-right" size="sm" tone="secondary" /> : null}
    </View>
  );

  if (!onPress) {
    return (
      <View testID={testID} accessibilityLabel={title}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
        borderRadius: radii.lg,
      })}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
});
