import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from './src/components';
import { getApiBaseUrl } from './src/config/apiConfig';
import { createAppQueryClient } from './src/config/queryClient';
import { RootNavigator } from './src/navigation/RootNavigator';
import { defaultAuthRepository } from './src/repositories/authRepository';
import { configureForegroundNotificationHandler } from './src/services/pushNotifications';
import { useFcmRegistrationLifecycle } from './src/services/usePushNotificationsLifecycle';
import { useSessionStore } from './src/store/sessionStore';
import { ThemeProvider } from './src/theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore splash prevent errors in test/web environments.
});

configureForegroundNotificationHandler();

const queryClient = createAppQueryClient();

export default function App() {
  useFcmRegistrationLifecycle(queryClient);

  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (!getApiBaseUrl()) return;
    let active = true;
    defaultAuthRepository
      .getCurrentSession()
      .then((restored) => {
        if (active && restored && !useSessionStore.getState().session) {
          useSessionStore.getState().setSession(restored);
        }
      })
      .catch(() => {
        // Invalid/unreachable session keeps user on Login safely.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {
        // Ignore splash hide errors in non-native environments.
      });
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <RootNavigator />
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
