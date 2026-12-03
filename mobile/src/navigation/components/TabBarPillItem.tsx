import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon, Text } from '../../components';
import { MIN_TOUCH_TARGET_DP, TAB_BAR_INACTIVE_OPACITY, useTheme } from '../../theme';
import {
  TAB_BAR_ACTIVE_PILL_HEIGHT_DP,
  TAB_BAR_INACTIVE_WIDTH_DP,
  TAB_SPRING_CONFIG,
  type TabVisualMeta,
} from './tabBarLayout';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface TabBarPillItemProps {
  readonly routeKey: string;
  readonly routeName: string;
  readonly meta: TabVisualMeta;
  readonly isFocused: boolean;
  readonly fontScaleOverride?: number;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
}

/**
 * Single tab button inside FloatingPillTabBar:
 * - Active: 44dp lime pill expanding to fit black 20dp icon + shortLabel
 * - Inactive: fixed 48dp width, 24dp icon at ~65% off-white opacity, zero label
 * - Press scale 0.96 + Reanimated spring (instant/opacity when Reduce Motion is enabled)
 */
export function TabBarPillItem({
  routeName,
  meta,
  isFocused,
  fontScaleOverride,
  onPress,
  onLongPress,
}: TabBarPillItemProps) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const { colors, radii, spacing, typography } = theme;

  const pressScale = useSharedValue(1);
  const labelProgress = useSharedValue(isFocused ? 1 : 0);

  useEffect(() => {
    const target = isFocused ? 1 : 0;
    labelProgress.set(
      reducedMotion ? withTiming(target, { duration: 0 }) : withSpring(target, TAB_SPRING_CONFIG)
    );
  }, [isFocused, labelProgress, reducedMotion]);

  const pressAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reducedMotion ? 1 : pressScale.value }],
  }));

  const labelAnimStyle = useAnimatedStyle(() => ({
    opacity: labelProgress.value,
  }));

  const showDot = Boolean(meta.badge);

  return (
    <AnimatedPressable
      testID={`tab-${routeName}`}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        if (!reducedMotion) {
          pressScale.set(withSpring(0.96, TAB_SPRING_CONFIG));
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          pressScale.set(withSpring(1, TAB_SPRING_CONFIG));
        }
      }}
      accessibilityRole="tab"
      accessibilityLabel={meta.label}
      accessibilityState={{ selected: isFocused }}
      style={[
        styles.base,
        isFocused ? styles.activeItem : styles.inactiveItem,
        {
          minHeight: MIN_TOUCH_TARGET_DP,
          height: isFocused ? TAB_BAR_ACTIVE_PILL_HEIGHT_DP : MIN_TOUCH_TARGET_DP,
          width: isFocused ? undefined : TAB_BAR_INACTIVE_WIDTH_DP,
          backgroundColor: isFocused ? colors.accent : 'transparent',
          borderRadius: radii.pill,
          paddingHorizontal: isFocused ? spacing[8] : 0,
        },
        pressAnimStyle,
      ]}
    >
      <View
        style={[
          styles.innerRow,
          { gap: isFocused ? spacing[4] : 0 },
          !isFocused ? { opacity: TAB_BAR_INACTIVE_OPACITY } : undefined,
        ]}
      >
        <View style={styles.iconBox}>
          <Icon
            name={meta.icon}
            size={isFocused ? 'md' : 'lg'}
            color={isFocused ? colors.onAccent : colors.tabBarInactive}
          />
          {showDot ? (
            <View
              testID={`tab-badge-${routeName}`}
              style={[
                styles.dot,
                {
                  backgroundColor: isFocused ? colors.onAccent : colors.accent,
                  borderColor: isFocused ? colors.accent : colors.tabBarBg,
                  borderRadius: radii.pill,
                },
              ]}
            />
          ) : null}
        </View>

        {isFocused ? (
          <Animated.View style={labelAnimStyle}>
            <Text
              testID={`tab-label-${routeName}`}
              variant="caption"
              color={colors.onAccent}
              maxFontSizeMultiplier={1.4}
              style={
                fontScaleOverride
                  ? {
                      fontSize: typography.caption.fontSize * fontScaleOverride,
                      lineHeight: typography.caption.lineHeight * fontScaleOverride,
                    }
                  : undefined
              }
            >
              {meta.shortLabel}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeItem: {
    flex: 1,
  },
  inactiveItem: {
    flexGrow: 0,
    flexShrink: 0,
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 7,
    height: 7,
    borderWidth: 1,
  },
});
