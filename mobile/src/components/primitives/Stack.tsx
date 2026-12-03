import React from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';

import { useTheme } from '../../theme';
import type { SpacingTokenKey } from './Box';

export interface StackProps extends ViewProps {
  readonly direction?: 'row' | 'column';
  readonly gap?: SpacingTokenKey;
  readonly align?: ViewStyle['alignItems'];
  readonly justify?: ViewStyle['justifyContent'];
  readonly wrap?: ViewStyle['flexWrap'];
}

/** Token-spaced flex stack container (`Stack`, `HStack`, `VStack`). */
export function Stack({
  direction = 'column',
  gap = 12,
  align,
  justify,
  wrap,
  style,
  children,
  ...rest
}: StackProps) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: direction,
          gap: theme.spacing[gap],
          alignItems: align,
          justifyContent: justify,
          flexWrap: wrap,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

export function HStack(props: Omit<StackProps, 'direction'>) {
  return <Stack direction="row" align="center" {...props} />;
}

export function VStack(props: Omit<StackProps, 'direction'>) {
  return <Stack direction="column" {...props} />;
}
