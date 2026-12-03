import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '../../components';
import { MIN_TOUCH_TARGET_DP, typography } from '../../theme';

export const TAB_BAR_HEIGHT_DP = 64;
export const TAB_BAR_HORIZONTAL_MARGIN_DP = 16;
export const TAB_BAR_BOTTOM_MARGIN_DP = 12;
export const TAB_BAR_ACTIVE_PILL_HEIGHT_DP = 44;
export const TAB_BAR_INACTIVE_WIDTH_DP = MIN_TOUCH_TARGET_DP;
export const TAB_BAR_PILL_HORIZONTAL_PADDING_DP = 8;
export const TAB_BAR_ITEM_GAP_DP = 2;
export const TAB_BAR_CLEARANCE_DP = TAB_BAR_HEIGHT_DP + TAB_BAR_BOTTOM_MARGIN_DP + 20;

export const TAB_SPRING_CONFIG = {
  damping: 18,
  stiffness: 180,
} as const;

export interface TabVisualMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: IconName;
  readonly badge?: boolean;
}

export const ROUTE_META: Record<string, TabVisualMeta> = {
  StudentHomeTab: { label: 'Home', shortLabel: 'Home', icon: 'home', badge: false },
  TimetableTab: { label: 'Timetable', shortLabel: 'Schedule', icon: 'calendar', badge: false },
  AttendanceTab: {
    label: 'Attendance',
    shortLabel: 'Attend',
    icon: 'check-circle-2',
    badge: false,
  },
  AssignmentsTab: {
    label: 'Assignments',
    shortLabel: 'Tasks',
    icon: 'clipboard-list',
    badge: false,
  },
  FacultyHomeTab: { label: 'Home', shortLabel: 'Home', icon: 'home', badge: false },
  ClassesTab: { label: 'Classes', shortLabel: 'Classes', icon: 'book-open', badge: false },
  FacultyAttendanceTab: { label: 'Attendance', shortLabel: 'Mark', icon: 'users', badge: false },
  FacultyAssignmentsTab: {
    label: 'Assignments',
    shortLabel: 'Tasks',
    icon: 'clipboard-list',
    badge: false,
  },
  MoreTab: { label: 'More', shortLabel: 'More', icon: 'more-horizontal', badge: false },
};

/**
 * Shared scroll bottom-padding hook for all tab screens:
 * bar height (64dp) + safe-area inset + bottom margin (12dp) + breathing room.
 */
export function useTabBarBottomPadding(extraSpacing = 16): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_HEIGHT_DP + insets.bottom + TAB_BAR_BOTTOM_MARGIN_DP + extraSpacing;
}

/**
 * Computes exact rendered tab bar geometry for verifying that 3-5 tabs fit on narrow
 * 360dp phones even at fontScale = 1.3 without wrapping or ellipsis truncation.
 */
export function measureTabBarBudget(screenWidthDp = 360, tabCount = 5, fontScale = 1.3) {
  const barWidth = Math.max(0, screenWidthDp - TAB_BAR_HORIZONTAL_MARGIN_DP * 2);
  const innerWidth = Math.max(0, barWidth - 2 - TAB_BAR_PILL_HORIZONTAL_PADDING_DP * 2);
  const inactiveCount = Math.max(0, tabCount - 1);
  const gapsWidth = Math.max(0, tabCount - 1) * TAB_BAR_ITEM_GAP_DP;
  const activePillWidth = Math.max(
    0,
    innerWidth - inactiveCount * TAB_BAR_INACTIVE_WIDTH_DP - gapsWidth
  );
  // Active pill internals: 8dp left + 20dp icon + 4dp gap + 8dp right = 40dp.
  const textSlotWidth = Math.max(0, activePillWidth - 40);
  const effectiveFontSize = typography.caption.fontSize * fontScale;
  // Conservative uppercase/mixed-case average advance width for Plus Jakarta Sans SemiBold.
  const estimateTextWidth = (text: string) => text.length * effectiveFontSize * 0.58;

  return {
    barWidth,
    inactiveTabWidth: TAB_BAR_INACTIVE_WIDTH_DP,
    activePillWidth,
    textSlotWidth,
    estimateTextWidth,
    fitsShortLabel: (shortLabel: string) => estimateTextWidth(shortLabel) <= textSlotWidth,
  };
}
