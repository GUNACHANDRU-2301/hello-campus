import React from 'react';
import { RefreshControl as RNRefreshControl, type RefreshControlProps } from 'react-native';

import { useTheme } from '../../theme';

/** Theme-synced pull-to-refresh control for lists and scroll screens. */
export function RefreshControl(props: RefreshControlProps) {
  const { theme } = useTheme();
  return (
    <RNRefreshControl
      tintColor={theme.colors.accentText}
      colors={[theme.colors.onAccent]}
      progressBackgroundColor={theme.colors.accent}
      {...props}
    />
  );
}
