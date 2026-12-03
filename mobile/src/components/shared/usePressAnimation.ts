import { useCallback } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../../theme';

/**
 * Shared 60fps press-scale animation helper that respects system Reduce Motion.
 */
export function usePressAnimation(disabled = false) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const onPressIn = useCallback(() => {
    if (disabled || reducedMotion) return;
    scale.set(
      withTiming(theme.motion.pressScale, {
        duration: theme.motion.duration.fast,
      })
    );
  }, [disabled, reducedMotion, scale, theme.motion.duration.fast, theme.motion.pressScale]);

  const onPressOut = useCallback(() => {
    if (reducedMotion) {
      scale.set(1);
      return;
    }
    scale.set(
      withTiming(1, {
        duration: theme.motion.duration.fast,
      })
    );
  }, [reducedMotion, scale, theme.motion.duration.fast]);

  return { animatedStyle, onPressIn, onPressOut };
}
