import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Box, Chip, HStack, Icon, Text, VStack } from '..';
import type { UserRole } from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';
import { useUiStore } from '../../store/uiStore';
import { MIN_TOUCH_TARGET_DP, useTheme } from '../../theme';

export interface DevRoleSwitcherProps {
  readonly onOpenDesignSystem?: () => void;
}

const ROLES: readonly { label: string; value: UserRole | null }[] = [
  { label: 'Auth', value: null },
  { label: 'Student', value: 'student' },
  { label: 'Faculty', value: 'faculty' },
  { label: 'Admin', value: 'admin' },
];

/**
 * Collapsible dev-only role & sample-data preview chip (`DEV`) visible strictly
 * when `__DEV__` is true. Never covers the greeting or tab bar, and excluded in release builds.
 */
export function DevRoleSwitcher({ onOpenDesignSystem }: DevRoleSwitcherProps) {
  const { theme } = useTheme();
  const { colors, radii, spacing } = theme;
  const session = useSessionStore((s) => s.session);
  const setDevPreviewRole = useSessionStore((s) => s.setDevPreviewRole);
  const devSampleDataEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const setDevSampleDataEnabled = useUiStore((s) => s.setDevSampleDataEnabled);
  const [expanded, setExpanded] = useState(false);

  if (!__DEV__) {
    return null;
  }

  const activeRole = session?.user.role ?? null;

  return (
    <View testID="dev-role-switcher" style={styles.wrapper}>
      {!expanded ? (
        <Pressable
          testID="dev-chip-toggle"
          onPress={() => setExpanded(true)}
          accessibilityRole="button"
          accessibilityLabel="Open developer preview controls"
          accessibilityState={{ expanded: false }}
          style={[
            styles.chip,
            {
              minHeight: MIN_TOUCH_TARGET_DP,
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.borderStrong,
              borderRadius: radii.pill,
              paddingHorizontal: spacing[12],
              gap: spacing[4],
            },
          ]}
        >
          <Icon name="settings" size="xs" tone="accent" />
          <Text variant="caption" tone="accent">
            DEV
          </Text>
          {devSampleDataEnabled ? (
            <Text variant="caption" tone="secondary">
              · Sample
            </Text>
          ) : null}
          <Icon name="chevron-down" size="xs" tone="secondary" />
        </Pressable>
      ) : (
        <Box bg="surfaceMuted" p={12} radius="lg" border testID="dev-role-switcher-expanded">
          <VStack gap={8}>
            <HStack justify="space-between" wrap="wrap" gap={8}>
              <Text variant="caption" tone="accent">
                DEV PREVIEW · NOT REAL AUTH
              </Text>
              <HStack gap={8}>
                <Chip
                  label="Sample data"
                  selected={devSampleDataEnabled}
                  onPress={() => setDevSampleDataEnabled(!devSampleDataEnabled)}
                  testID="dev-sample-data-toggle"
                />
                {onOpenDesignSystem ? (
                  <Chip
                    label="UI Kit"
                    leftIcon="sparkles"
                    onPress={onOpenDesignSystem}
                    testID="dev-open-design-system"
                  />
                ) : null}
                <Chip label="Hide" onPress={() => setExpanded(false)} testID="dev-chip-toggle" />
              </HStack>
            </HStack>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.row}
            >
              {ROLES.map((item) => (
                <Chip
                  key={item.label}
                  label={item.label}
                  selected={activeRole === item.value}
                  onPress={() => setDevPreviewRole(item.value)}
                  testID={`dev-role-${item.value ?? 'auth'}`}
                />
              ))}
            </ScrollView>
          </VStack>
        </Box>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
});
