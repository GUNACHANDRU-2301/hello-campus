import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React, { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '../../components';
import { triggerSelectionHaptic } from '../../components/shared/haptics';
import { useTheme } from '../../theme';
import {
  ROUTE_META,
  TAB_BAR_BOTTOM_MARGIN_DP,
  TAB_BAR_CLEARANCE_DP,
  TAB_BAR_HEIGHT_DP,
  TAB_BAR_HORIZONTAL_MARGIN_DP,
  TAB_BAR_ITEM_GAP_DP,
  TAB_BAR_PILL_HORIZONTAL_PADDING_DP,
  type TabVisualMeta,
  useTabBarBottomPadding,
} from './tabBarLayout';
import { TabBarPillItem } from './TabBarPillItem';

export { TAB_BAR_CLEARANCE_DP, useTabBarBottomPadding };

export interface TabBarPreviewItem {
  readonly key: string;
  readonly name: string;
  readonly meta: TabVisualMeta;
}

export interface FloatingPillTabBarViewProps {
  readonly items: readonly TabBarPreviewItem[];
  readonly activeIndex: number;
  readonly onSelectIndex: (index: number, item: TabBarPreviewItem) => void;
  readonly onLongPressItem?: (index: number, item: TabBarPreviewItem) => void;
  readonly inlinePreview?: boolean;
  readonly fontScaleOverride?: number;
  readonly testID?: string;
}

/**
 * Pure themed floating pill tab bar shared across live React Navigation tabs
 * and the Design System preview showcase.
 */
export function FloatingPillTabBarView({
  items,
  activeIndex,
  onSelectIndex,
  onLongPressItem,
  inlinePreview = false,
  fontScaleOverride,
  testID = 'floating-pill-tab-bar',
}: FloatingPillTabBarViewProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { colors, isDark, radii, spacing } = theme;

  const pillSurface = (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[
        styles.pill,
        isDark ? undefined : theme.elevation('md'),
        {
          height: TAB_BAR_HEIGHT_DP,
          backgroundColor: colors.tabBarBg,
          borderColor: colors.tabBarBorder,
          borderRadius: radii.pill,
          paddingHorizontal: spacing[8] || TAB_BAR_PILL_HORIZONTAL_PADDING_DP,
          gap: TAB_BAR_ITEM_GAP_DP,
        },
      ]}
    >
      {items.map((item, index) => (
        <TabBarPillItem
          key={item.key}
          routeKey={item.key}
          routeName={item.name}
          meta={item.meta}
          isFocused={activeIndex === index}
          fontScaleOverride={fontScaleOverride}
          onPress={() => onSelectIndex(index, item)}
          onLongPress={onLongPressItem ? () => onLongPressItem(index, item) : undefined}
        />
      ))}
    </View>
  );

  if (inlinePreview) {
    return pillSurface;
  }

  return (
    <View
      testID="floating-pill-tab-bar-wrapper"
      pointerEvents="box-none"
      style={[
        styles.outer,
        {
          bottom: insets.bottom + (spacing[12] || TAB_BAR_BOTTOM_MARGIN_DP),
          left: spacing[16] || TAB_BAR_HORIZONTAL_MARGIN_DP,
          right: spacing[16] || TAB_BAR_HORIZONTAL_MARGIN_DP,
        },
      ]}
    >
      {pillSurface}
    </View>
  );
}

/**
 * React Navigation floating bottom tab bar with keyboard hiding, Reanimated spring
 * motion, active-tab scroll-to-top emission, and haptic feedback on tab change only.
 */
export function FloatingPillTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (keyboardOpen) {
    return null;
  }

  const items: readonly TabBarPreviewItem[] = state.routes.map((route) => {
    const descriptor = descriptors[route.key];
    const baseMeta = ROUTE_META[route.name] ?? {
      label: descriptor?.options.title ?? route.name,
      shortLabel: (descriptor?.options.title ?? route.name).slice(0, 7),
      icon: 'home' as IconName,
      badge: false,
    };
    return {
      key: route.key,
      name: route.name,
      meta: baseMeta,
    };
  });

  return (
    <FloatingPillTabBarView
      items={items}
      activeIndex={state.index}
      onSelectIndex={(index, item) => {
        const isFocused = state.index === index;
        const event = navigation.emit({
          type: 'tabPress',
          target: item.key,
          canPreventDefault: true,
        });
        if (!isFocused && !event.defaultPrevented) {
          triggerSelectionHaptic();
          navigation.navigate(item.name);
        }
      }}
      onLongPressItem={(_index, item) => {
        navigation.emit({
          type: 'tabLongPress',
          target: item.key,
        });
      }}
    />
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    width: '100%',
    maxWidth: 460,
  },
});
