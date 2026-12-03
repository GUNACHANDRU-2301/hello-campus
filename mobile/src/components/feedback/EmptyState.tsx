import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { Button } from '../inputs/Button';
import { Icon, type IconName } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface EmptyStateProps {
  readonly icon?: IconName;
  readonly illustration?: React.ReactNode;
  readonly title: string;
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly testID?: string;
}

/** Friendly empty state with icon/illustration slot and optional CTA. */
export function EmptyState({
  icon = 'sparkles',
  illustration,
  title,
  message,
  actionLabel,
  onAction,
  testID,
}: EmptyStateProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radii.xl,
          padding: spacing[24],
          gap: spacing[12],
        },
      ]}
    >
      {illustration ? (
        illustration
      ) : (
        <View
          style={[
            styles.iconCircle,
            {
              width: 56,
              height: 56,
              borderRadius: radii.pill,
              backgroundColor: colors.surfaceMuted,
            },
          ]}
        >
          <Icon name={icon} size="lg" tone="accent" />
        </View>
      )}
      <Text variant="h3" align="center">
        {title}
      </Text>
      <Text variant="bodySmall" tone="secondary" align="center">
        {message}
      </Text>
      {actionLabel && onAction ? (
        <View style={{ marginTop: spacing[4] }}>
          <Button label={actionLabel} variant="primary" size="md" onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  iconCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
