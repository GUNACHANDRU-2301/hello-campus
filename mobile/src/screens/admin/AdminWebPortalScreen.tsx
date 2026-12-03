import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Box, Button, Icon, Logo, Text, VStack } from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { CAMPUS_RULES } from '../../config/campusRules';
import { useSessionStore } from '../../store/sessionStore';
import { useTheme } from '../../theme';

/**
 * Minimal mobile surface for Admin roles per product decision.
 */
export function AdminWebPortalScreen() {
  const { theme } = useTheme();
  const clearSession = useSessionStore((s) => s.clearSession);
  const { colors, radii, spacing } = theme;

  return (
    <SafeAreaView
      testID="admin-web-portal-screen"
      style={[styles.safe, { backgroundColor: colors.background, padding: spacing[24] }]}
    >
      <VStack gap={16}>
        <Logo variant="full" size={26} enforceClearSpace={false} />
        {__DEV__ ? <DevRoleSwitcher /> : null}
      </VStack>

      <Box bg="surface" p={24} radius="xl" border elevation="sm">
        <VStack gap={16} align="center">
          <View
            style={[
              styles.iconCircle,
              {
                width: 64,
                height: 64,
                borderRadius: radii.pill,
                backgroundColor: colors.surfaceMuted,
              },
            ]}
          >
            <Icon name="shield-alert" size="lg" tone="accent" />
          </View>
          <Text variant="h2" align="center">
            {CAMPUS_RULES.adminWebPortalLabel}
          </Text>
          <Text variant="bodySmall" tone="secondary" align="center">
            Administrator dashboards, scheduling, and user management are available on the web
            portal.
          </Text>
        </VStack>
      </Box>

      <Button
        label="Sign Out"
        variant="secondary"
        leftIcon="log-out"
        fullWidth
        onPress={clearSession}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    justifyContent: 'space-between',
  },
  iconCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
