import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HStack, Logo, SegmentedControl, Spacer, Text, VStack } from '../../components';
import { useTheme, type ThemeMode } from '../../theme';
import { PrimitivesAndInputsSection } from './sections/PrimitivesAndInputsSection';
import { SurfacesFeedbackDomainSection } from './sections/SurfacesFeedbackDomainSection';
import { TabBarShowcaseSection } from './sections/TabBarShowcaseSection';

const THEME_MODES = [
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
  { label: 'System', value: 'system' },
] as const;

/**
 * Dev-only living Figma reference rendering every Hello Campus component and state.
 */
export function DesignSystemScreen() {
  const { theme, mode, resolvedMode, setMode } = useTheme();
  const { colors, spacing } = theme;

  if (!__DEV__) {
    return null;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          padding: spacing[16],
          paddingBottom: spacing[48],
          gap: spacing[20],
        }}
      >
        <VStack gap={12}>
          <HStack justify="space-between">
            <Logo variant="full" size={24} enforceClearSpace={false} />
            <Text variant="caption" tone="accent">
              DEV · {resolvedMode.toUpperCase()}
            </Text>
          </HStack>
          <SegmentedControl<ThemeMode>
            options={THEME_MODES}
            value={mode}
            onChange={setMode}
            testID="design-system-theme-toggle"
          />
        </VStack>

        <PrimitivesAndInputsSection />
        <Spacer size={8} />
        <SurfacesFeedbackDomainSection />
        <Spacer size={8} />
        <TabBarShowcaseSection />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
