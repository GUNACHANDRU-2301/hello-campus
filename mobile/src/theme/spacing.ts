import type { ViewStyle } from 'react-native';

/** 4pt spacing scale (4, 8, 12, 16, 20, 24, 32, 40, 48). */
export const spacing = {
  0: 0,
  4: 4,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
  40: 40,
  48: 48,
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export type ElevationLevel = 'none' | 'sm' | 'md' | 'lg';

export const lightShadows: Record<ElevationLevel, ViewStyle> = {
  none: {},
  sm: {
    shadowColor: '#171717',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  md: {
    shadowColor: '#171717',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  lg: {
    shadowColor: '#171717',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
};

/** Dark mode favors crisp border separation over blurred drop shadows. */
export const darkShadows: Record<ElevationLevel, ViewStyle> = {
  none: {},
  sm: { elevation: 0 },
  md: { elevation: 0 },
  lg: { elevation: 0 },
};

/** Minimum Android touch target size per accessibility & thumb-zone guidelines. */
export const MIN_TOUCH_TARGET_DP = 48;
