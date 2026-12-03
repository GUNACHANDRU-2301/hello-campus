import React, { useState } from 'react';
import { View } from 'react-native';

import { Card, SectionHeader, SegmentedControl, Text, VStack } from '../../../components';
import {
  FloatingPillTabBarView,
  type TabBarPreviewItem,
} from '../../../navigation/components/FloatingPillTabBar';
import { measureTabBarBudget, ROUTE_META } from '../../../navigation/components/tabBarLayout';
import { ThemeProvider, useTheme } from '../../../theme';

const ALL_FIVE_TABS: readonly TabBarPreviewItem[] = [
  { key: 's-1', name: 'StudentHomeTab', meta: ROUTE_META.StudentHomeTab! },
  {
    key: 's-2',
    name: 'TimetableTab',
    meta: { ...ROUTE_META.TimetableTab!, badge: true },
  },
  { key: 's-3', name: 'AttendanceTab', meta: ROUTE_META.AttendanceTab! },
  { key: 's-4', name: 'AssignmentsTab', meta: ROUTE_META.AssignmentsTab! },
  { key: 's-5', name: 'MoreTab', meta: ROUTE_META.MoreTab! },
];

const SCALE_OPTIONS = [
  { label: 'Scale 1.0×', value: '1.0' },
  { label: 'Scale 1.3×', value: '1.3' },
] as const;

const THEME_PREVIEW_OPTIONS = [
  { label: 'Light bar', value: 'light' },
  { label: 'Dark bar', value: 'dark' },
] as const;

/**
 * UI Kit Tab Bar showcase: 3, 4, and 5 tabs, interactive active tab switching,
 * Light/Dark surface comparison, and Font Scale 1.0 vs 1.3 verification.
 */
export function TabBarShowcaseSection() {
  const { theme } = useTheme();
  const [fontScaleStr, setFontScaleStr] = useState<'1.0' | '1.3'>('1.0');
  const [previewMode, setPreviewMode] = useState<'light' | 'dark'>('light');
  const [active3, setActive3] = useState(0);
  const [active4, setActive4] = useState(1);
  const [active5, setActive5] = useState(2);

  const fontScale = fontScaleStr === '1.3' ? 1.3 : 1.0;
  const budget5 = measureTabBarBudget(360, 5, fontScale);

  return (
    <VStack gap={16} testID="uikit-tabbar-section">
      <SectionHeader
        title="Floating Pill Tab Bar (Redesigned)"
        subtitle={`360dp @ ${fontScale}× active pill ${Math.round(budget5.activePillWidth)}dp (${Math.round(budget5.textSlotWidth)}dp text)`}
      />

      <SegmentedControl<'1.0' | '1.3'>
        testID="uikit-tabbar-scale-toggle"
        options={SCALE_OPTIONS}
        value={fontScaleStr}
        onChange={setFontScaleStr}
      />

      <SegmentedControl<'light' | 'dark'>
        testID="uikit-tabbar-theme-toggle"
        options={THEME_PREVIEW_OPTIONS}
        value={previewMode}
        onChange={setPreviewMode}
      />

      <ThemeProvider initialMode={previewMode} key={previewMode}>
        <Card variant="outlined" padding={16}>
          <VStack gap={16}>
            <VStack gap={8}>
              <Text variant="caption" tone="secondary">
                3 Tabs (Tap any tab)
              </Text>
              <FloatingPillTabBarView
                testID="uikit-tabbar-3"
                inlinePreview
                fontScaleOverride={fontScale}
                items={ALL_FIVE_TABS.slice(0, 3)}
                activeIndex={active3}
                onSelectIndex={(idx) => setActive3(idx)}
              />
            </VStack>

            <VStack gap={8}>
              <Text variant="caption" tone="secondary">
                4 Tabs (Tap any tab)
              </Text>
              <FloatingPillTabBarView
                testID="uikit-tabbar-4"
                inlinePreview
                fontScaleOverride={fontScale}
                items={ALL_FIVE_TABS.slice(0, 4)}
                activeIndex={active4}
                onSelectIndex={(idx) => setActive4(idx)}
              />
            </VStack>

            <VStack gap={8}>
              <Text variant="caption" tone="secondary">
                5 Tabs · Student w/ badge dot on Timetable (Tap any tab)
              </Text>
              <View style={{ maxWidth: 360 - theme.spacing[32] }}>
                <FloatingPillTabBarView
                  testID="uikit-tabbar-5"
                  inlinePreview
                  fontScaleOverride={fontScale}
                  items={ALL_FIVE_TABS}
                  activeIndex={active5}
                  onSelectIndex={(idx) => setActive5(idx)}
                />
              </View>
            </VStack>
          </VStack>
        </Card>
      </ThemeProvider>
    </VStack>
  );
}
