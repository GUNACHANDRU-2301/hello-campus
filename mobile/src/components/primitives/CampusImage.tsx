import { Image } from 'expo-image';
import React, { useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { getApiBaseUrl } from '../../config/apiConfig';
import { useSessionStore } from '../../store/sessionStore';
import { useTheme } from '../../theme';
import { Skeleton } from '../feedback/Skeleton';
import { Icon } from './Icon';
import { Text } from './Text';

export interface CampusImageProps {
  readonly uri: string;
  readonly altText?: string;
  readonly fallbackLabel?: string;
  readonly contentFit?: 'cover' | 'contain';
  readonly radius?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

/**
 * Expo Go-compatible `expo-image` wrapper with loading skeleton,
 * broken-image fallback UI, and accessible `altText` labeling.
 */
export function CampusImage({
  uri,
  altText,
  fallbackLabel = 'Announcement image',
  contentFit = 'cover',
  radius,
  style,
  testID,
}: CampusImageProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const accessToken = useSessionStore((s) => s.session?.accessToken);
  const rawUri = uri.trim();
  const baseUrl = getApiBaseUrl();
  const resolvedUri = rawUri.startsWith('/') && baseUrl ? `${baseUrl}${rawUri}` : rawUri;
  const isBackendAsset = Boolean(
    accessToken && baseUrl && (rawUri.startsWith('/') || resolvedUri.startsWith(baseUrl))
  );
  const [isLoading, setIsLoading] = useState(Boolean(resolvedUri));
  const [hasError, setHasError] = useState(!resolvedUri);
  const borderRadius = radius ?? radii.md;
  const a11yLabel = altText?.trim() || fallbackLabel;

  if (hasError || !resolvedUri) {
    return (
      <View
        testID={testID ? `${testID}-fallback` : undefined}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${a11yLabel} unavailable`}
        style={[
          styles.fallback,
          {
            borderRadius,
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
            gap: spacing[4],
            padding: spacing[12],
          },
          style,
        ]}
      >
        <Icon name="alert-circle" size="md" tone="secondary" />
        <Text variant="caption" tone="secondary" align="center">
          Image unavailable
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { borderRadius }, style]}>
      <Image
        testID={testID}
        source={
          isBackendAsset
            ? { uri: resolvedUri, headers: { Authorization: `Bearer ${accessToken}` } }
            : { uri: resolvedUri }
        }
        contentFit={contentFit}
        transition={150}
        accessible
        accessibilityRole="image"
        accessibilityLabel={a11yLabel}
        style={StyleSheet.absoluteFill}
        onLoad={() => setIsLoading(false)}
        onLoadEnd={() => setIsLoading(false)}
        onError={() => {
          setIsLoading(false);
          setHasError(true);
        }}
      />
      {isLoading ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Skeleton width="100%" height="100%" radius="md" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
