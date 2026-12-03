import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { Button } from '../inputs/Button';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export interface ErrorStateProps {
  readonly title?: string;
  readonly message: string;
  readonly retryLabel?: string;
  readonly onRetry: () => void;
  readonly testID?: string;
}

/** Recoverable error state with clear message and mandatory retry CTA. */
export function ErrorState({
  title = 'Could not load this view',
  message,
  retryLabel = 'Try again',
  onRetry,
  testID,
}: ErrorStateProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const danger = colors.semantic.danger;

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: danger.border,
          borderRadius: radii.xl,
          padding: spacing[24],
          gap: spacing[12],
        },
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          {
            width: 56,
            height: 56,
            borderRadius: radii.pill,
            backgroundColor: danger.bg,
          },
        ]}
      >
        <Icon name="alert-circle" size="lg" color={danger.fg} />
      </View>
      <Text variant="h3" align="center">
        {title}
      </Text>
      <Text variant="bodySmall" tone="secondary" align="center">
        {message}
      </Text>
      <View style={{ marginTop: spacing[4] }}>
        <Button label={retryLabel} leftIcon="refresh-cw" variant="secondary" onPress={onRetry} />
      </View>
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
