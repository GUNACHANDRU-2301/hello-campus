import {
  type AccentColorId,
  DEFAULT_ACCENT_COLOR_ID,
  getAccentPreset,
} from './accentPresets';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedThemeMode = 'light' | 'dark';

export interface SemanticColorPair {
  readonly bg: string;
  readonly fg: string;
  readonly border: string;
}

export interface AttendanceStatusStyle extends SemanticColorPair {
  readonly label: string;
  readonly shortLabel: string;
  readonly iconName: 'check-circle-2' | 'x-circle' | 'clock-3' | 'briefcase';
}

export const TAB_BAR_INACTIVE_OPACITY = 0.65 as const;

export const BRAND_COLORS = {
  lime: '#B8F500',
  black: '#171717',
  offWhite: '#F8F8F5',
  white: '#FFFFFF',
} as const;

export const LIME_SCALE = {
  50: '#F4FCE0',
  100: '#E7F9B8',
  200: '#D4F778',
  300: '#C5F63B',
  400: '#B8F500',
  500: '#9FD400',
  600: '#7CA600',
  700: '#496600',
  800: '#354B00',
  900: '#223100',
} as const;

export interface ThemeColors {
  readonly brand: typeof BRAND_COLORS;
  readonly lime: typeof LIME_SCALE;
  readonly background: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly surfaceMuted: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly textDisabled: string;
  readonly textInverse: string;
  readonly accent: string;
  readonly accentPressed: string;
  readonly accentSubtle: string;
  readonly accentMuted: string;
  readonly accentBorder: string;
  readonly accentText: string;
  readonly onAccent: string;
  readonly tabBarBg: string;
  readonly tabBarBorder: string;
  readonly tabBarInactive: string;
  readonly skeletonBase: string;
  readonly skeletonHighlight: string;
  readonly overlayScrim: string;
  readonly semantic: {
    readonly success: SemanticColorPair;
    readonly warning: SemanticColorPair;
    readonly danger: SemanticColorPair;
    readonly info: SemanticColorPair;
  };
  readonly attendance: {
    readonly present: AttendanceStatusStyle;
    readonly absent: AttendanceStatusStyle;
    readonly late: AttendanceStatusStyle;
    readonly onDuty: AttendanceStatusStyle;
  };
}

const lightSemantic = {
  success: { bg: '#E6F6EC', fg: '#135D33', border: '#A9DEC0' },
  warning: { bg: '#FEF3D6', fg: '#7A4900', border: '#F3D283' },
  danger: { bg: '#FDE8E8', fg: '#991B1B', border: '#F5B5B5' },
  info: { bg: '#E7F1FC', fg: '#154B8A', border: '#B1D0F5' },
} as const;

const darkSemantic = {
  success: { bg: '#132D1E', fg: '#6EE79E', border: '#24593B' },
  warning: { bg: '#32240B', fg: '#FCD34D', border: '#5E4313' },
  danger: { bg: '#341618', fg: '#FCA5A5', border: '#63282C' },
  info: { bg: '#152538', fg: '#93C5FD', border: '#25446B' },
} as const;

export const lightColors: ThemeColors = {
  brand: BRAND_COLORS,
  lime: LIME_SCALE,
  background: '#F8F8F5',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EFEFE9',
  border: '#DDDCD4',
  borderStrong: '#C5C4BA',
  textPrimary: '#171717',
  textSecondary: '#5E5E5A',
  textDisabled: '#8F8F89',
  textInverse: '#F8F8F5',
  accent: BRAND_COLORS.lime,
  accentPressed: LIME_SCALE[500],
  accentSubtle: LIME_SCALE[100],
  accentMuted: LIME_SCALE[100],
  accentBorder: LIME_SCALE[600],
  accentText: LIME_SCALE[700],
  onAccent: BRAND_COLORS.black,
  tabBarBg: BRAND_COLORS.black,
  tabBarBorder: BRAND_COLORS.black,
  tabBarInactive: BRAND_COLORS.offWhite,
  skeletonBase: '#E7E7E0',
  skeletonHighlight: '#F2F2EC',
  overlayScrim: 'rgba(23, 23, 23, 0.45)',
  semantic: lightSemantic,
  attendance: {
    present: {
      ...lightSemantic.success,
      label: 'Present',
      shortLabel: 'P',
      iconName: 'check-circle-2',
    },
    absent: { ...lightSemantic.danger, label: 'Absent', shortLabel: 'A', iconName: 'x-circle' },
    late: { ...lightSemantic.warning, label: 'Late', shortLabel: 'L', iconName: 'clock-3' },
    onDuty: { ...lightSemantic.info, label: 'On Duty', shortLabel: 'OD', iconName: 'briefcase' },
  },
};

export const darkColors: ThemeColors = {
  brand: BRAND_COLORS,
  lime: LIME_SCALE,
  background: '#121211',
  surface: '#1A1A18',
  surfaceElevated: '#242421',
  surfaceMuted: '#20201D',
  border: '#2E2E29',
  borderStrong: '#45453E',
  textPrimary: '#F8F8F5',
  textSecondary: '#A8A8A2',
  textDisabled: '#6E6E68',
  textInverse: '#171717',
  accent: BRAND_COLORS.lime,
  accentPressed: LIME_SCALE[300],
  accentSubtle: LIME_SCALE[900],
  accentMuted: LIME_SCALE[900],
  accentBorder: BRAND_COLORS.lime,
  accentText: BRAND_COLORS.lime,
  onAccent: BRAND_COLORS.black,
  tabBarBg: '#1F1F1F',
  tabBarBorder: '#2E2E29',
  tabBarInactive: BRAND_COLORS.offWhite,
  skeletonBase: '#252522',
  skeletonHighlight: '#32322D',
  overlayScrim: 'rgba(0, 0, 0, 0.65)',
  semantic: darkSemantic,
  attendance: {
    present: {
      ...darkSemantic.success,
      label: 'Present',
      shortLabel: 'P',
      iconName: 'check-circle-2',
    },
    absent: { ...darkSemantic.danger, label: 'Absent', shortLabel: 'A', iconName: 'x-circle' },
    late: { ...darkSemantic.warning, label: 'Late', shortLabel: 'L', iconName: 'clock-3' },
    onDuty: { ...darkSemantic.info, label: 'On Duty', shortLabel: 'OD', iconName: 'briefcase' },
  },
};

/** Builds resolved theme colors by layering the selected accent preset over base light/dark tokens. */
export function buildThemeColors(
  mode: ResolvedThemeMode,
  accentId: AccentColorId = DEFAULT_ACCENT_COLOR_ID
): ThemeColors {
  const base = mode === 'dark' ? darkColors : lightColors;
  const preset = getAccentPreset(accentId);
  const variant = mode === 'dark' ? preset.dark : preset.light;
  return {
    ...base,
    accent: preset.hex,
    accentPressed: variant.pressed,
    accentSubtle: variant.subtle,
    accentMuted: variant.subtle,
    accentBorder: variant.border,
    accentText: variant.text,
    onAccent: preset.onAccent,
  };
}
