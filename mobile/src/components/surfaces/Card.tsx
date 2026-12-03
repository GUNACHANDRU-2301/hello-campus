import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { usePressAnimation } from '../shared/usePressAnimation';

export type CardVariant = 'elevated' | 'outlined' | 'muted' | 'darkAccent';

export interface CardProps {
  readonly children: React.ReactNode;
  readonly variant?: CardVariant;
  readonly onPress?: () => void;
  readonly padding?: 12 | 16 | 20 | 24;
  readonly style?: ViewStyle;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Primary surface container with generous pill-aligned corner radii and press scale.
 */
export function Card({
  children,
  variant = 'elevated',
  onPress,
  padding = 16,
  style,
  accessibilityLabel,
  testID,
}: CardProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(!onPress);

  const variantStyleMap: Record<CardVariant, ViewStyle> = {
    elevated: {
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
      borderWidth: 1,
      ...theme.elevation('sm'),
    },
    outlined: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
    },
    muted: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
      borderWidth: 1,
    },
    darkAccent: {
      backgroundColor: colors.brand.black,
      borderColor: colors.borderStrong,
      borderWidth: 1,
    },
  };

  const baseStyle: ViewStyle = {
    borderRadius: radii.xl,
    padding: spacing[padding],
    ...variantStyleMap[variant],
  };

  if (onPress) {
    return (
      <AnimatedPressable
        testID={testID}
        onPress={() => {
          triggerSelectionHaptic();
          onPress();
        }}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[styles.base, baseStyle, animatedStyle, style]}
      >
        {children}
      </AnimatedPressable>
    );
  }

  return (
    <View testID={testID} style={[styles.base, baseStyle, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});
