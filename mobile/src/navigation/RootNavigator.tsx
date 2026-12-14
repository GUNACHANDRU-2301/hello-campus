import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavTheme,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineBanner } from '../components/feedback/OfflineBanner';
import { Text } from '../components/primitives/Text';
import { revalidateStoredSession } from '../features/auth/useSessionLifecycle';
import { defaultAuthRepository } from '../repositories/authRepository';

import { AdminWebPortalScreen } from '../screens/admin/AdminWebPortalScreen';
import { ForcePasswordChangeScreen } from '../screens/auth/ForcePasswordChangeScreen';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
import { EventDetailsScreen } from '../screens/shared/EventDetailsScreen';
import { EventsScreen } from '../screens/shared/EventsScreen';
import { MaterialsScreen } from '../screens/shared/MaterialsScreen';
import { ProfileSettingsScreen } from '../screens/shared/ProfileSettingsScreen';
import { useNotificationTapNavigation } from '../services/usePushNotificationsLifecycle';
import { useSessionStore } from '../store/sessionStore';
import { useTheme } from '../theme';
import { AuthStack } from './AuthStack';
import { FacultyTabs } from './FacultyTabs';
import { StudentTabs } from './StudentTabs';
import type { AppStackParamList } from './types';

const AppStack = createNativeStackNavigator<AppStackParamList>();

const DevDesignSystemScreen: React.ComponentType | null = __DEV__
  ? // Guarded require inside __DEV__ ensures Metro excludes DesignSystemScreen from release bundles.
    (
      require('../screens/dev/DesignSystemScreen') as typeof import('../screens/dev/DesignSystemScreen')
    ).DesignSystemScreen
  : null;

function RoleStack({ tabs }: { readonly tabs: React.ComponentType }) {
  const { theme } = useTheme();
  return (
    <AppStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.background },
        headerTintColor: theme.colors.textPrimary,
        headerShadowVisible: false,
      }}
    >
      <AppStack.Screen name="MainTabs" component={tabs} options={{ headerShown: false }} />
      <AppStack.Screen name="Materials" component={MaterialsScreen} />
      <AppStack.Screen name="Announcements" component={AnnouncementsScreen} />
      <AppStack.Screen name="Events" component={EventsScreen} options={{ title: 'Campus Events' }} />
      <AppStack.Screen
        name="EventDetails"
        component={EventDetailsScreen}
        options={{ title: 'Event Details' }}
      />
      <AppStack.Screen
        name="ProfileSettings"
        component={ProfileSettingsScreen}
        options={{ title: 'Profile & Settings' }}
      />
      {__DEV__ && DevDesignSystemScreen ? (
        <AppStack.Screen
          name="DesignSystem"
          component={DevDesignSystemScreen}
          options={{ title: 'Design System (Dev)' }}
        />
      ) : null}
    </AppStack.Navigator>
  );
}

/**
 * Role-based navigation root gate (UX only; backend remains source of truth for permissions).
 */
export function RootNavigator() {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const session = useSessionStore((s) => s.session);
  const isDevPreview = useSessionStore((s) => s.isDevPreview);
  const sessionStatus = useSessionStore((s) => s.sessionStatus);
  const isSessionOffline = useSessionStore((s) => s.isSessionOffline);
  const navigationRef = useNavigationContainerRef<AppStackParamList>();
  const [isNavReady, setIsNavReady] = useState(false);

  useNotificationTapNavigation({ navigationRef, isNavReady, session });

  const navTheme = useMemo<NavTheme>(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.accent,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.textPrimary,
        border: theme.colors.border,
        notification: theme.colors.accent,
      },
    };
  }, [isDark, theme]);

  if (sessionStatus === 'hydrating' && !session) {
    return (
      <View
        testID="session-hydrating-screen"
        style={[styles.hydratingContainer, { backgroundColor: theme.colors.background }]}
      >
        <ActivityIndicator size="large" color={theme.colors.accent} />
        <Text variant="bodySmall" color={theme.colors.textSecondary}>
          Restoring session...
        </Text>
      </View>
    );
  }

  const role = session?.user.role;
  const showOfflineSessionBanner = Boolean(session && isSessionOffline && !isDevPreview);

  return (
    <View style={styles.root}>
      {showOfflineSessionBanner ? (
        <View
          style={{
            paddingTop: insets.top + theme.spacing[8],
            paddingHorizontal: theme.spacing[16],
            paddingBottom: theme.spacing[8],
            backgroundColor: theme.colors.background,
          }}
        >
          <OfflineBanner
            testID="session-offline-banner"
            visible
            message="Reconnecting to campus servers. Showing saved offline session."
            onRetry={() => void revalidateStoredSession(defaultAuthRepository, queryClient)}
          />
        </View>
      ) : null}
      <NavigationContainer
        ref={navigationRef}
        onReady={() => setIsNavReady(true)}
        theme={navTheme}
      >
        {!session ? (
          <AuthStack />
        ) : session.user.mustRotatePassword ? (
          <ForcePasswordChangeScreen />
        ) : role === 'admin' ? (
          <AdminWebPortalScreen />
        ) : role === 'faculty' ? (
          <RoleStack tabs={FacultyTabs} />
        ) : (
          <RoleStack tabs={StudentTabs} />
        )}
      </NavigationContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  hydratingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
});
