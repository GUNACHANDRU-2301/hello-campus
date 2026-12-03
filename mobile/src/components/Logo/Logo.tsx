import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BRAND_COLORS, useTheme } from '../../theme';
import { LOGO_PATHS } from './logoPaths';

export type LogoVariant = 'mark' | 'full';
export type LogoTone = 'lime' | 'black' | 'white';
export type LogoSurfaceTone = 'light' | 'dark';

export interface LogoProps {
  /** 'mark' renders the standalone H symbol; 'full' renders the horizontal lockup. */
  readonly variant?: LogoVariant;
  /** Brand color tone. Defaults to 'black' on light surfaces and 'white' on dark surfaces. */
  readonly tone?: LogoTone;
  /** Height of the logo glyph in dp. Width scales proportionally to preserve aspect ratio. */
  readonly size?: number;
  /** Surface tone behind the logo to enforce contrast rules (no lime logo on light surfaces). */
  readonly surfaceTone?: LogoSurfaceTone;
  /** Enforce minimum clear space (>= mark stem width on all sides). Defaults to true. */
  readonly enforceClearSpace?: boolean;
  readonly style?: ViewStyle;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
}

const TONE_HEX_MAP: Record<LogoTone, string> = {
  lime: BRAND_COLORS.lime,
  black: BRAND_COLORS.black,
  white: BRAND_COLORS.white,
};

/**
 * Checks whether a logo tone obeys Hello Campus brand surface contrast rules:
 * never place lime logo on light/off-white surfaces; avoid black on dark or white on light.
 */
export function isValidLogoSurface(tone: LogoTone, surface: LogoSurfaceTone): boolean {
  if (surface === 'light') {
    return tone === 'black';
  }
  return tone === 'white' || tone === 'lime';
}

/**
 * Single reusable Hello Campus logo component. All logo usage must go through this component.
 */
export function Logo({
  variant = 'mark',
  tone,
  size,
  surfaceTone,
  enforceClearSpace = true,
  style,
  testID,
  accessibilityLabel = 'Hello Campus',
}: LogoProps) {
  const { isDark } = useTheme();
  const effectiveSurface: LogoSurfaceTone = surfaceTone ?? (isDark ? 'dark' : 'light');
  const resolvedTone: LogoTone = tone ?? (effectiveSurface === 'dark' ? 'white' : 'black');

  if (__DEV__ && !isValidLogoSurface(resolvedTone, effectiveSurface)) {
    console.warn(
      `[Logo] Brand contrast rule violation: tone="${resolvedTone}" should not be placed on a "${effectiveSurface}" surface.`
    );
  }

  const spec = LOGO_PATHS[variant];
  const targetHeight = size ?? (variant === 'mark' ? 36 : 28);
  const targetWidth = Math.round((targetHeight * spec.width) / spec.height);
  const clearSpace = enforceClearSpace
    ? Math.ceil((targetHeight * spec.stemWidth) / spec.height)
    : 0;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.container, { padding: clearSpace }, style]}
    >
      <Svg
        width={targetWidth}
        height={targetHeight}
        viewBox={spec.viewBox}
        fill="none"
        preserveAspectRatio="xMidYMid meet"
      >
        <Path d={spec.pathD} fill={TONE_HEX_MAP[resolvedTone]} fillRule="evenodd" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
