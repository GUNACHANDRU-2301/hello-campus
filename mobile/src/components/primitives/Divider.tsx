import React from 'react';
import { View, type ViewStyle } from 'react-native';

import { useTheme } from '../../theme';
import type { SpacingTokenKey } from './Box';

export interface DividerProps {
  readonly orientation?: 'horizontal' | 'vertical';
  readonly margin?: SpacingTokenKey;
  readonly style?: ViewStyle;
}

/** Subtle warm-gray hairline separator respecting current theme border color. */
export function Divider({ orientation = 'horizontal', margin = 0, style }: DividerProps) {
  const { theme } = useTheme();
  const marginPx = theme.spacing[margin];

  if (orientation === 'vertical') {
    return (
      <View
        style={[
          {
            width: 1,
            alignSelf: 'stretch',
            backgroundColor: theme.colors.border,
            marginHorizontal: marginPx,
          },
          style,
        ]}
      />
    );
  }

  return (
    <View
      style={[
        {
          height: 1,
          width: '100%',
          backgroundColor: theme.colors.border,
          marginVertical: marginPx,
        },
        style,
      ]}
    />
  );
}
