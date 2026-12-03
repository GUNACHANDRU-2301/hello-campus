import React, { useEffect } from 'react';
import { type DimensionValue, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../../theme';

export interface SkeletonProps {
  readonly width?: DimensionValue;
  readonly height?: DimensionValue;
  readonly radius?: 'sm' | 'md' | 'lg' | 'xl' | 'pill';
  readonly style?: ViewStyle;
  readonly testID?: string;
}

/** Animated theme-aware skeleton placeholder (no spinner-only loading screens). */
export function Skeleton({
  width = '100%',
  height = 16,
  radius = 'md',
  style,
  testID,
}: SkeletonProps) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) return;
    opacity.value = withRepeat(withTiming(0.45, { duration: 750 }), -1, true);
  }, [opacity, reducedMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      testID={testID}
      accessibilityLabel="Loading placeholder"
      style={[
        {
          width,
          height,
          borderRadius: theme.radii[radius],
          backgroundColor: theme.colors.skeletonBase,
        },
        animStyle,
        style,
      ]}
    />
  );
}

/** Multi-line skeleton card preset matching standard Hello Campus list cards. */
export function SkeletonCard({ testID }: { readonly testID?: string }) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radii.xl,
        padding: spacing[16],
        gap: spacing[12],
      }}
    >
      <Skeleton width="35%" height={14} radius="pill" />
      <Skeleton width="80%" height={20} radius="md" />
      <Skeleton width="60%" height={14} radius="md" />
    </View>
  );
}

export function SkeletonList({ count = 3 }: { readonly count?: number }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: theme.spacing[12] }}>
      {Array.from({ length: count }, (_, idx) => (
        <SkeletonCard key={`sk-${idx}`} />
      ))}
    </View>
  );
}
