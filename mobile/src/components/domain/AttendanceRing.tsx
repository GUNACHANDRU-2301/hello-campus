import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { CAMPUS_RULES } from '../../config/campusRules';
import { useTheme } from '../../theme';
import { Tag } from '../primitives/Tag';
import { Text } from '../primitives/Text';

export interface AttendanceRingProps {
  readonly percentage: number;
  readonly attended?: number;
  readonly total?: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly thresholdPercent?: number;
  readonly testID?: string;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Smooth Reanimated circular attendance gauge with automatic threshold warning.
 */
export function AttendanceRing({
  percentage,
  attended,
  total,
  size = 112,
  strokeWidth = 10,
  thresholdPercent = CAMPUS_RULES.lowAttendanceThresholdPercent,
  testID,
}: AttendanceRingProps) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const { colors, spacing } = theme;

  const clamped = Math.max(0, Math.min(100, percentage));
  const isLow = clamped < thresholdPercent;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const progress = useSharedValue(reducedMotion ? clamped / 100 : 0);

  useEffect(() => {
    const target = clamped / 100;
    progress.value = reducedMotion
      ? target
      : withTiming(target, { duration: theme.motion.duration.slow });
  }, [clamped, progress, reducedMotion, theme.motion.duration.slow]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const ringColor = isLow ? colors.semantic.danger.fg : colors.accent;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      accessibilityLabel={`Attendance ${Math.round(clamped)} percent${isLow ? `, below ${thresholdPercent}% requirement` : ''}`}
      style={[styles.wrapper, { gap: spacing[8] }]}
    >
      <View style={[styles.svgBox, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.surfaceMuted}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeLinecap="round"
            fill="none"
            rotation="-90"
            origin={`${size / 2}, ${size / 2}`}
            animatedProps={animatedProps}
          />
        </Svg>
        <View style={styles.centerText}>
          <Text variant="h2">{Math.round(clamped)}%</Text>
          {attended !== undefined && total !== undefined ? (
            <Text variant="caption" tone="secondary">
              {attended}/{total}
            </Text>
          ) : null}
        </View>
      </View>

      {isLow ? (
        <Tag label={`Below ${thresholdPercent}%`} tone="danger" icon="alert-triangle" size="sm" />
      ) : (
        <Tag label="On track" tone="success" icon="check-circle-2" size="sm" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
  },
  svgBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
