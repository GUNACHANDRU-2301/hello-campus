import React from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';

import { radii, spacing, useTheme, type ElevationLevel } from '../../theme';

export type SpacingTokenKey = keyof typeof spacing;
export type RadiusTokenKey = keyof typeof radii;
export type BoxSurface =
  'transparent' | 'background' | 'surface' | 'surfaceElevated' | 'surfaceMuted' | 'accent' | 'dark';

export interface BoxProps extends ViewProps {
  readonly bg?: BoxSurface;
  readonly p?: SpacingTokenKey;
  readonly px?: SpacingTokenKey;
  readonly py?: SpacingTokenKey;
  readonly pt?: SpacingTokenKey;
  readonly pb?: SpacingTokenKey;
  readonly pl?: SpacingTokenKey;
  readonly pr?: SpacingTokenKey;
  readonly radius?: RadiusTokenKey;
  readonly border?: boolean;
  readonly elevation?: ElevationLevel;
}

/**
 * Token-driven layout container replacing raw Views with hardcoded colors or spacing.
 */
export function Box({
  bg = 'transparent',
  p,
  px,
  py,
  pt,
  pb,
  pl,
  pr,
  radius,
  border = false,
  elevation = 'none',
  style,
  children,
  ...rest
}: BoxProps) {
  const { theme } = useTheme();
  const { colors } = theme;

  const bgMap: Record<BoxSurface, string> = {
    transparent: 'transparent',
    background: colors.background,
    surface: colors.surface,
    surfaceElevated: colors.surfaceElevated,
    surfaceMuted: colors.surfaceMuted,
    accent: colors.accent,
    dark: colors.brand.black,
  };

  const computed: ViewStyle = {
    backgroundColor: bgMap[bg],
    padding: p !== undefined ? theme.spacing[p] : undefined,
    paddingHorizontal: px !== undefined ? theme.spacing[px] : undefined,
    paddingVertical: py !== undefined ? theme.spacing[py] : undefined,
    paddingTop: pt !== undefined ? theme.spacing[pt] : undefined,
    paddingBottom: pb !== undefined ? theme.spacing[pb] : undefined,
    paddingLeft: pl !== undefined ? theme.spacing[pl] : undefined,
    paddingRight: pr !== undefined ? theme.spacing[pr] : undefined,
    borderRadius: radius !== undefined ? theme.radii[radius] : undefined,
    borderWidth: border ? 1 : undefined,
    borderColor: border ? colors.border : undefined,
  };

  return (
    <View style={[computed, theme.elevation(elevation), style]} {...rest}>
      {children}
    </View>
  );
}
