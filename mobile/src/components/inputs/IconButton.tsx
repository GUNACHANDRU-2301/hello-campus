import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { usePressAnimation } from '../shared/usePressAnimation';
import { Icon, type IconName } from '../primitives/Icon';

export type IconButtonVariant = 'ghost' | 'surface' | 'accent' | 'danger';

export interface IconButtonProps {
  readonly icon: IconName;
  readonly accessibilityLabel: string;
  readonly onPress?: () => void;
  readonly variant?: IconButtonVariant;
  readonly disabled?: boolean;
  readonly testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** 48dp square/pill icon-only button with mandatory accessibility label. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'surface',
  disabled = false,
  testID,
}: IconButtonProps) {
  const { theme } = useTheme();
  const { colors, radii } = theme;
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(disabled);

  const palette: Record<IconButtonVariant, { bg: string; fg: string; border: string }> = {
    ghost: { bg: 'transparent', fg: colors.textPrimary, border: 'transparent' },
    surface: { bg: colors.surface, fg: colors.textPrimary, border: colors.border },
    accent: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
    danger: {
      bg: colors.semantic.danger.bg,
      fg: colors.semantic.danger.fg,
      border: colors.semantic.danger.border,
    },
  };

  const p = palette[variant];

  return (
    <AnimatedPressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        triggerSelectionHaptic();
        onPress?.();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={[
        styles.btn,
        animatedStyle,
        {
          width: MIN_TOUCH_TARGET_DP,
          height: MIN_TOUCH_TARGET_DP,
          borderRadius: radii.pill,
          backgroundColor: p.bg,
          borderColor: p.border,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Icon name={icon} size="md" color={p.fg} />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
