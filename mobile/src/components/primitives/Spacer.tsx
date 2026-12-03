import React from 'react';
import { View } from 'react-native';

import { useTheme } from '../../theme';
import type { SpacingTokenKey } from './Box';

export interface SpacerProps {
  readonly size?: SpacingTokenKey;
  readonly horizontal?: boolean;
}

/** Fixed token spacer for rhythmic 4pt layout breathing room. */
export function Spacer({ size = 16, horizontal = false }: SpacerProps) {
  const { theme } = useTheme();
  const value = theme.spacing[size];
  return <View style={horizontal ? { width: value } : { height: value }} />;
}
