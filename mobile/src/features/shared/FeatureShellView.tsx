import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HStack, Logo, Text, VStack } from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { useTabBarBottomPadding } from '../../navigation/components/FloatingPillTabBar';
import { useTabScrollToTop } from '../../navigation/components/useTabScrollToTop';
import { useTheme } from '../../theme';

export interface FeatureShellViewProps {
  readonly title: string;
  readonly subtitle: string;
  readonly badgeText?: string;
  readonly onOpenDesignSystem?: () => void;
  readonly children?: React.ReactNode;
  readonly showTabClearance?: boolean;
  readonly testID?: string;
}

/** Clean, safe-area aware layout shell shared across Phase C navigation routes. */
export function FeatureShellView({
  title,
  subtitle,
  badgeText,
  onOpenDesignSystem,
  children,
  showTabClearance = true,
  testID,
}: FeatureShellViewProps) {
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const scrollRef = useTabScrollToTop();
  const bottomPadding = useTabBarBottomPadding(spacing[16]);

  return (
    <SafeAreaView testID={testID} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          padding: spacing[16],
          paddingBottom: showTabClearance ? bottomPadding : spacing[24],
          gap: spacing[16],
        }}
      >
        <HStack justify="space-between">
          <Logo variant="mark" size={28} enforceClearSpace={false} />
          {badgeText ? (
            <Text variant="caption" tone="accent">
              {badgeText}
            </Text>
          ) : null}
        </HStack>

        <VStack gap={4}>
          <Text variant="h1">{title}</Text>
          <Text variant="bodySmall" tone="secondary">
            {subtitle}
          </Text>
        </VStack>

        {__DEV__ ? <DevRoleSwitcher onOpenDesignSystem={onOpenDesignSystem} /> : null}

        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
