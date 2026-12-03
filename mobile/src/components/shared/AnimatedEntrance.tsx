import React, { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '../../theme';

export interface AnimatedEntranceProps {
  /** Zero-based stagger step (45ms per step). */
  readonly index?: number;
  readonly children: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Subtle section entrance animation: opacity 0->1 + 8dp vertical slide over 200ms.
 * Respects system Reduce Motion by jumping directly to resting values.
 */
export function AnimatedEntrance({ index = 0, children, style }: AnimatedEntranceProps) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 8);

  useEffect(() => {
    if (reducedMotion) {
      opacity.set(1);
      translateY.set(0);
      return;
    }
    const delayMs = Math.max(0, index) * 45;
    opacity.set(withDelay(delayMs, withTiming(1, { duration: motion.duration.normal })));
    translateY.set(withDelay(delayMs, withTiming(0, { duration: motion.duration.normal })));
  }, [index, opacity, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[animStyle, style]}>{children}</Animated.View>;
}
