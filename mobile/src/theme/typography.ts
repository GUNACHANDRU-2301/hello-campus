import type { TextStyle } from 'react-native';

export const FONT_FAMILIES = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export type TypographyVariant =
  'display' | 'h1' | 'h2' | 'h3' | 'title' | 'body' | 'bodySmall' | 'label' | 'caption';

export type TypeStyleToken = Required<
  Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing'>
> & {
  readonly fontWeight: '400' | '500' | '600' | '700';
};

export const typography: Record<TypographyVariant, TypeStyleToken> = {
  display: {
    fontFamily: FONT_FAMILIES.bold,
    fontWeight: '700',
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.6,
  },
  h1: {
    fontFamily: FONT_FAMILIES.bold,
    fontWeight: '700',
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontWeight: '600',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.25,
  },
  h3: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontWeight: '600',
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.15,
  },
  title: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0,
  },
  body: {
    fontFamily: FONT_FAMILIES.regular,
    fontWeight: '400',
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0,
  },
  bodySmall: {
    fontFamily: FONT_FAMILIES.regular,
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.05,
  },
  label: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontWeight: '600',
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0.1,
  },
  caption: {
    fontFamily: FONT_FAMILIES.medium,
    fontWeight: '500',
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.2,
  },
};
