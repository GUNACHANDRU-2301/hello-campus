import { ACCENT_COLOR_PRESETS, type AccentColorId } from './accentPresets';
import {
  buildThemeColors,
  darkColors,
  lightColors,
  TAB_BAR_INACTIVE_OPACITY,
  type ThemeColors,
} from './colors';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function blendOverHex(fgHex: string, alpha: number, bgHex: string): string {
  const [fr, fg, fb] = hexToRgb(fgHex);
  const [br, bg, bb] = hexToRgb(bgHex);
  const ch = (f: number, b: number) =>
    Math.round(alpha * f + (1 - alpha) * b)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(fr, br)}${ch(fg, bg)}${ch(fb, bb)}`.toUpperCase();
}

function linearizeChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Compute WCAG 2.1 relative luminance for a 6-digit hex color. */
export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

/** Compute WCAG 2.1 contrast ratio between two 6-digit hex colors. */
export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = getRelativeLuminance(foregroundHex);
  const l2 = getRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastAuditEntry {
  readonly theme: 'light' | 'dark';
  readonly pair: string;
  readonly fg: string;
  readonly bg: string;
  readonly ratio: number;
  readonly required: number;
  readonly passes: boolean;
}

function collectThemePairs(themeName: 'light' | 'dark', c: ThemeColors): ContrastAuditEntry[] {
  const checks: { pair: string; fg: string; bg: string; required: number }[] = [
    { pair: 'textPrimary / background', fg: c.textPrimary, bg: c.background, required: 4.5 },
    { pair: 'textPrimary / surface', fg: c.textPrimary, bg: c.surface, required: 4.5 },
    { pair: 'textPrimary / surfaceMuted', fg: c.textPrimary, bg: c.surfaceMuted, required: 4.5 },
    { pair: 'textSecondary / background', fg: c.textSecondary, bg: c.background, required: 4.5 },
    { pair: 'textSecondary / surface', fg: c.textSecondary, bg: c.surface, required: 4.5 },
    {
      pair: 'textSecondary / surfaceMuted',
      fg: c.textSecondary,
      bg: c.surfaceMuted,
      required: 4.5,
    },
    { pair: 'onAccent / accent (lime)', fg: c.onAccent, bg: c.accent, required: 4.5 },
    { pair: 'offWhite / tabBarBg', fg: c.tabBarInactive, bg: c.tabBarBg, required: 4.5 },
    {
      pair: 'tabBarInactive (65% offWhite) / tabBarBg',
      fg: blendOverHex(c.tabBarInactive, TAB_BAR_INACTIVE_OPACITY, c.tabBarBg),
      bg: c.tabBarBg,
      required: 4.5,
    },
    { pair: 'accent (lime) / tabBarBg', fg: c.accent, bg: c.tabBarBg, required: 4.5 },
    { pair: 'accentText / background', fg: c.accentText, bg: c.background, required: 4.5 },
    { pair: 'accentText / surface', fg: c.accentText, bg: c.surface, required: 4.5 },
    { pair: 'accentText / accentSubtle', fg: c.accentText, bg: c.accentSubtle, required: 4.5 },
    {
      pair: 'success fg / bg',
      fg: c.semantic.success.fg,
      bg: c.semantic.success.bg,
      required: 4.5,
    },
    {
      pair: 'warning fg / bg',
      fg: c.semantic.warning.fg,
      bg: c.semantic.warning.bg,
      required: 4.5,
    },
    { pair: 'danger fg / bg', fg: c.semantic.danger.fg, bg: c.semantic.danger.bg, required: 4.5 },
    { pair: 'info fg / bg', fg: c.semantic.info.fg, bg: c.semantic.info.bg, required: 4.5 },
  ];

  return checks.map((item) => {
    const ratio = getContrastRatio(item.fg, item.bg);
    return {
      theme: themeName,
      ...item,
      ratio,
      passes: ratio >= item.required,
    };
  });
}

/** Run full WCAG AA contrast verification across light and dark theme pairs. */
export function auditThemeContrast(accentId?: AccentColorId): ContrastAuditEntry[] {
  const light = accentId ? buildThemeColors('light', accentId) : lightColors;
  const dark = accentId ? buildThemeColors('dark', accentId) : darkColors;
  return [...collectThemePairs('light', light), ...collectThemePairs('dark', dark)];
}

/** Run WCAG AA contrast verification across every accent preset in both light and dark modes. */
export function auditAllAccentPresetsContrast(): readonly {
  readonly accentId: AccentColorId;
  readonly entries: readonly ContrastAuditEntry[];
}[] {
  return ACCENT_COLOR_PRESETS.map((preset) => ({
    accentId: preset.id,
    entries: auditThemeContrast(preset.id),
  }));
}
