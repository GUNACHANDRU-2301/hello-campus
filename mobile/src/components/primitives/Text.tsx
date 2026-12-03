import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useTheme, type TypographyVariant } from '../../theme';

export type TextTone =
  | 'primary'
  | 'secondary'
  | 'disabled'
  | 'inverse'
  | 'onAccent'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export interface TextProps extends RNTextProps {
  readonly variant?: TypographyVariant;
  readonly tone?: TextTone;
  readonly color?: string;
  readonly align?: TextStyle['textAlign'];
}

/**
 * Themed typography primitive enforcing Hello Campus type scale, contrast tokens,
 * and system font-scaling compatibility (tested up to 1.3x+).
 */
export function Text({
  variant = 'body',
  tone = 'primary',
  color,
  align,
  maxFontSizeMultiplier = 1.4,
  style,
  children,
  ...rest
}: TextProps) {
  const { theme } = useTheme();
  const { colors, typography } = theme;

  const toneColorMap: Record<TextTone, string> = {
    primary: colors.textPrimary,
    secondary: colors.textSecondary,
    disabled: colors.textDisabled,
    inverse: colors.textInverse,
    onAccent: colors.onAccent,
    accent: colors.accentText,
    success: colors.semantic.success.fg,
    warning: colors.semantic.warning.fg,
    danger: colors.semantic.danger.fg,
    info: colors.semantic.info.fg,
  };

  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[typography[variant], { color: color ?? toneColorMap[tone], textAlign: align }, style]}
      {...rest}
    >
      {children}
    </RNText>
  );
}
