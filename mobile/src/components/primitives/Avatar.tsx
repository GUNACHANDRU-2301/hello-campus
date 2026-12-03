import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { Text } from './Text';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';
export type AvatarTone = 'neutral' | 'lime' | 'dark';

export interface AvatarProps {
  readonly name: string;
  readonly uri?: string;
  readonly size?: AvatarSize;
  readonly tone?: AvatarTone;
  readonly testID?: string;
}

const AVATAR_SIZE_MAP: Record<AvatarSize, number> = {
  sm: 32,
  md: 40,
  lg: 48,
  xl: 64,
};

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

/**
 * Circular avatar with automatic initials fallback and theme-aware tones.
 */
export function Avatar({ name, uri, size = 'md', tone = 'lime', testID }: AvatarProps) {
  const { theme } = useTheme();
  const { colors, radii } = theme;
  const dimension = AVATAR_SIZE_MAP[size];

  const bgMap: Record<AvatarTone, string> = {
    neutral: colors.surfaceMuted,
    lime: colors.accent,
    dark: colors.brand.black,
  };

  const fgMap: Record<AvatarTone, string> = {
    neutral: colors.textPrimary,
    lime: colors.onAccent,
    dark: colors.brand.offWhite,
  };

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${name} avatar`}
      style={[
        styles.container,
        {
          width: dimension,
          height: dimension,
          borderRadius: radii.pill,
          backgroundColor: bgMap[tone],
          borderColor: colors.border,
          borderWidth: tone === 'neutral' ? 1 : 0,
        },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: dimension, height: dimension, borderRadius: radii.pill }}
          resizeMode="cover"
        />
      ) : (
        <Text
          variant={
            size === 'xl' ? 'h2' : size === 'lg' ? 'title' : size === 'md' ? 'label' : 'caption'
          }
          color={fgMap[tone]}
        >
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
