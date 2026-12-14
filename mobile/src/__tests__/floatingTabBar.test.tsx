import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Keyboard, ScrollView, StyleSheet, Text as RNText } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import {
  FloatingPillTabBar,
  FloatingPillTabBarView,
  type TabBarPreviewItem,
} from '../navigation/components/FloatingPillTabBar';
import {
  measureTabBarBudget,
  ROUTE_META,
  TAB_BAR_HEIGHT_DP,
  TAB_BAR_INACTIVE_WIDTH_DP,
} from '../navigation/components/tabBarLayout';
import { useTabScrollToTop } from '../navigation/components/useTabScrollToTop';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_360 = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 12 },
};

const STUDENT_ITEMS: readonly TabBarPreviewItem[] = [
  { key: 'k-home', name: 'StudentHomeTab', meta: ROUTE_META.StudentHomeTab! },
  { key: 'k-tt', name: 'TimetableTab', meta: { ...ROUTE_META.TimetableTab!, badge: true } },
  { key: 'k-att', name: 'AttendanceTab', meta: ROUTE_META.AttendanceTab! },
  { key: 'k-asg', name: 'AssignmentsTab', meta: ROUTE_META.AssignmentsTab! },
  { key: 'k-more', name: 'MoreTab', meta: ROUTE_META.MoreTab! },
];

const FACULTY_ITEMS: readonly TabBarPreviewItem[] = [
  { key: 'f-home', name: 'FacultyHomeTab', meta: ROUTE_META.FacultyHomeTab! },
  { key: 'f-cls', name: 'ClassesTab', meta: ROUTE_META.ClassesTab! },
  { key: 'f-att', name: 'FacultyAttendanceTab', meta: ROUTE_META.FacultyAttendanceTab! },
  { key: 'f-asg', name: 'FacultyAssignmentsTab', meta: ROUTE_META.FacultyAssignmentsTab! },
  { key: 'f-more', name: 'MoreTab', meta: ROUTE_META.MoreTab! },
];

describe('Redesigned FloatingPillTabBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fits all 5 Student and Faculty tabs on 360dp @ fontScale 1.3 with zero ellipsis or truncation', () => {
    const budget = measureTabBarBudget(360, 5, 1.3);
    expect(budget.barWidth).toBe(328);
    expect(budget.inactiveTabWidth).toBe(48);
    expect(budget.activePillWidth).toBeGreaterThanOrEqual(105);

    for (const item of [...STUDENT_ITEMS, ...FACULTY_ITEMS]) {
      expect(budget.fitsShortLabel(item.meta.shortLabel)).toBe(true);
    }
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders light (#171717 + shadow) and dark (#1F1F1F + border, no shadow) styling, full accessibility, badge dot, and active-only shortLabel in %s mode',
    async (mode) => {
      const tree = await render(
        <SafeAreaProvider initialMetrics={SAFE_360}>
          <ThemeProvider initialMode={mode}>
            <FloatingPillTabBarView
              items={STUDENT_ITEMS}
              activeIndex={1}
              onSelectIndex={jest.fn()}
            />
          </ThemeProvider>
        </SafeAreaProvider>
      );

      const bar = tree.getByTestId('floating-pill-tab-bar');
      const flatStyle = StyleSheet.flatten(bar.props.style);
      expect(flatStyle).toMatchObject({
        height: TAB_BAR_HEIGHT_DP,
        backgroundColor: mode === 'light' ? '#171717' : '#1F1F1F',
        borderColor: mode === 'light' ? '#171717' : '#2E2E29',
        borderWidth: 1,
      });
      if (mode === 'light') {
        expect(flatStyle.elevation ?? 0).toBeGreaterThan(0);
        expect(flatStyle.shadowOpacity ?? 0).toBeGreaterThan(0);
      } else {
        expect(flatStyle.elevation ?? 0).toBe(0);
      }

      // Active tab (TimetableTab) shows shortLabel without numberOfLines truncation & full accessibilityLabel
      const activeTab = tree.getByTestId('tab-TimetableTab');
      expect(activeTab.props.accessibilityRole).toBe('tab');
      expect(activeTab.props.accessibilityLabel).toBe('Timetable');
      expect(activeTab.props.accessibilityState).toEqual({ selected: true });

      const activeLabel = tree.getByTestId('tab-label-TimetableTab');
      expect(activeLabel.props.children).toBe('Schedule');
      expect(activeLabel.props.numberOfLines).toBeUndefined();
      expect(activeLabel.props.ellipsizeMode).toBeUndefined();
      expect(tree.getByTestId('tab-badge-TimetableTab')).toBeTruthy();

      // Inactive tab renders fixed 48dp touch width, icon only (no label node)
      const inactiveTab = tree.getByTestId('tab-AttendanceTab');
      expect(inactiveTab.props.accessibilityLabel).toBe('Attendance');
      expect(inactiveTab.props.accessibilityState).toEqual({ selected: false });
      expect(inactiveTab.props.style).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ width: TAB_BAR_INACTIVE_WIDTH_DP, minHeight: 48 }),
        ])
      );
      expect(tree.queryByTestId('tab-label-AttendanceTab')).toBeNull();
    }
  );

  it('triggers zero haptics when pressing or changing tabs, hides on keyboard show/hide, scrolls active tab to top on re-press, and supports reduce-motion', async () => {
    const reducedSpy = jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const listeners = new Map<string, Set<() => void>>();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((eventName, cb) => {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName)!.add(cb as () => void);
      return { remove: () => listeners.get(eventName)?.delete(cb as () => void) } as ReturnType<
        typeof Keyboard.addListener
      >;
    });

    const scrollSpy = jest.fn();
    const Tab = createBottomTabNavigator();
    function TabA() {
      const ref = useTabScrollToTop();
      React.useEffect(() => {
        (ref as { current: unknown }).current = { scrollTo: scrollSpy };
      }, [ref]);
      return (
        <ScrollView ref={ref} testID="tab-a-scroll">
          <RNText>Screen A</RNText>
        </ScrollView>
      );
    }
    function TabB() {
      return <RNText>Screen B</RNText>;
    }

    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_360}>
        <ThemeProvider initialMode="light">
          <ToastProvider>
            <NavigationContainer>
              <Tab.Navigator tabBar={(props) => <FloatingPillTabBar {...props} />}>
                <Tab.Screen name="StudentHomeTab" component={TabA} />
                <Tab.Screen name="TimetableTab" component={TabB} />
              </Tab.Navigator>
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    // Re-pressing active tab -> NO haptic, scrolls Screen A to top
    await fireEvent.press(tree.getByTestId('tab-StudentHomeTab'));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(scrollSpy).toHaveBeenCalledWith({ y: 0, animated: true });

    // Switching to another tab -> still triggers zero app haptics
    await fireEvent.press(tree.getByTestId('tab-TimetableTab'));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    // Keyboard open hides bar, keyboard close restores it
    await act(async () => {
      listeners.get('keyboardDidShow')?.forEach((fn) => fn());
    });
    expect(tree.queryByTestId('floating-pill-tab-bar')).toBeNull();

    await act(async () => {
      listeners.get('keyboardDidHide')?.forEach((fn) => fn());
    });
    expect(tree.getByTestId('floating-pill-tab-bar')).toBeTruthy();

    reducedSpy.mockRestore();
  });
});
