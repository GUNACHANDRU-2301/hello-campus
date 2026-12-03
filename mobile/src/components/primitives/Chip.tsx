import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { useTheme } from '../../theme';
import { triggerSelectionHaptic } from '../shared/haptics';
import { usePressAnimation } from '../shared/usePressAnimation';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ChipProps {
  readonly label: string;
  readonly selected?: boolean;
  readonly onPress?: () => void;
  readonly leftIcon?: IconName;
  readonly disabled?: boolean;
  readonly testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Interactive filter or selection pill with 48dp accessible hit area. */
export function Chip({
  label,
  selected = false,
  onPress,
  leftIcon,
  disabled = false,
  testID,
}: ChipProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(disabled);

  const bg = selected ? colors.accent : colors.surface;
  const borderColor = selected ? colors.onAccent : colors.border;
  const fg = disabled ? colors.textDisabled : selected ? colors.onAccent : colors.textPrimary;

  return (
    <AnimatedPressable
      testID={testID}
      disabled={disabled || !onPress}
      onPress={() => {
        triggerSelectionHaptic();
        onPress?.();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={[
        styles.chip,
        animatedStyle,
        {
          backgroundColor: bg,
          borderColor,
          borderRadius: radii.pill,
          paddingHorizontal: spacing[16],
          paddingVertical: spacing[8],
          gap: spacing[8],
          opacity: disabled ? 0.55 : 1,
        },
      ]}
    >
      {leftIcon ? <Icon name={leftIcon} size="sm" color={fg} /> : null}
      <Text variant="label" color={fg}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    minHeight: 36,
  },
});
