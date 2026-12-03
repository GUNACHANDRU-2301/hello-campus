import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerLightHaptic } from '../shared/haptics';
import { usePressAnimation } from '../shared/usePressAnimation';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  readonly label: string;
  readonly onPress?: () => void;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly leftIcon?: IconName;
  readonly rightIcon?: IconName;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Primary action pill button (`primary` uses #B8F500 fill with #171717 text/icons).
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const isBlocked = disabled || loading;
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(isBlocked);

  const variantPalette: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
    secondary: { bg: colors.surfaceMuted, fg: colors.textPrimary, border: colors.border },
    ghost: { bg: 'transparent', fg: colors.textPrimary, border: 'transparent' },
    danger: {
      bg: colors.semantic.danger.bg,
      fg: colors.semantic.danger.fg,
      border: colors.semantic.danger.border,
    },
  };

  const sizeConfig: Record<ButtonSize, { height: number; px: number; text: 'label' | 'title' }> = {
    sm: { height: 40, px: spacing[16], text: 'label' },
    md: { height: MIN_TOUCH_TARGET_DP, px: spacing[20], text: 'title' },
    lg: { height: 54, px: spacing[24], text: 'title' },
  };

  const p = variantPalette[variant];
  const s = sizeConfig[size];

  return (
    <AnimatedPressable
      testID={testID}
      disabled={isBlocked}
      onPress={() => {
        if (variant === 'primary' || variant === 'danger') {
          triggerLightHaptic();
        }
        onPress?.();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={size === 'sm' ? 4 : 0}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={[
        styles.base,
        animatedStyle,
        {
          height: s.height,
          paddingHorizontal: s.px,
          backgroundColor: p.bg,
          borderColor: p.border,
          borderRadius: radii.pill,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          opacity: isBlocked ? 0.55 : 1,
          gap: spacing[8],
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={p.fg}
          testID={testID ? `${testID}-spinner` : undefined}
        />
      ) : leftIcon ? (
        <Icon name={leftIcon} size="sm" color={p.fg} />
      ) : null}
      <View>
        <Text variant={s.text} color={p.fg} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {!loading && rightIcon ? <Icon name={rightIcon} size="sm" color={p.fg} /> : null}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
