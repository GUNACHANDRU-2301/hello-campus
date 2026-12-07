import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { CAMPUS_RULES } from '../config/campusRules';
import type { AuthStackParamList } from '../navigation/types';
import type { AuthRepository, AuthSession } from '../repositories/types';
import { RootNavigator } from '../navigation/RootNavigator';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { OnboardingScreen } from '../screens/auth/OnboardingScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

function renderWithProviders(ui: React.ReactElement, mode: ThemeMode = 'light') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode={mode}>
          <ToastProvider>{ui}</ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 1: OnboardingScreen', () => {
  beforeEach(() => {
    useUiStore.setState({ isOnboardingDismissed: false });
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders 3 slides with dynamic campus rules and advances to Login in %s mode',
    async (mode) => {
      const tree = await renderWithProviders(
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Onboarding" component={OnboardingScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
          </Stack.Navigator>
        </NavigationContainer>,
        mode
      );

      expect(tree.getByText('Your Campus. Your World.')).toBeTruthy();
      expect(
        tree.getByText(
          `${CAMPUS_RULES.dayOrderCycleLength}-Day Cycle · ${CAMPUS_RULES.periodsPerDay} Periods`
        )
      ).toBeTruthy();
      expect(tree.getByText(`${CAMPUS_RULES.lowAttendanceThresholdPercent}%+ Target`)).toBeTruthy();

      await fireEvent.press(tree.getByTestId('onboarding-next'));
      await fireEvent.press(tree.getByTestId('onboarding-next'));
      expect(tree.getByText('Get Started')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('onboarding-next'));
      expect(tree.getByTestId('login-screen')).toBeTruthy();
      expect(useUiStore.getState().isOnboardingDismissed).toBe(true);
    }
  );
});

describe('Phase D Screen 2: LoginScreen', () => {
  beforeEach(() => {
    useSessionStore.setState({ session: null, isDevPreview: false });
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'validates fields, toggles password, and shows Server not connected when no backend exists (%s mode)',
    async (mode) => {
      const tree = await renderWithProviders(<LoginScreen />, mode);

      // Submit empty -> validation errors and required labels present
      expect(tree.getByText('Register Number / Staff ID / Email')).toBeTruthy();
      expect(tree.getByText('Password')).toBeTruthy();
      await fireEvent.press(tree.getByTestId('login-submit-button'));
      expect(tree.getByText('Enter your register number, staff ID, or email.')).toBeTruthy();
      expect(tree.getByText('Enter your password.')).toBeTruthy();
      expect(tree.queryByTestId('login-forgot-password')).toBeNull();

      // Toggle password visibility
      await fireEvent.press(tree.getByLabelText('Show password'));
      expect(tree.getByLabelText('Hide password')).toBeTruthy();

      // Valid inputs -> calls defaultAuthRepository -> clear Server not connected banner, no login
      await fireEvent.changeText(
        tree.getByTestId('login-identifier-input'),
        'ananya@hellocampus.edu'
      );
      await fireEvent.changeText(tree.getByTestId('login-password-input'), 'secret123');
      await fireEvent.press(tree.getByTestId('login-submit-button'));

      await waitFor(() => {
        expect(tree.getByTestId('login-error-banner')).toBeTruthy();
      });
      expect(tree.getByText('Server not connected')).toBeTruthy();
      expect(useSessionStore.getState().session).toBeNull();
    }
  );

  it('shows loading state while AuthRepository.login is pending and renders Forgot password only when supported', async () => {
    let resolveLogin!: (value: AuthSession) => void;
    const pendingRepo: AuthRepository = {
      login: jest.fn(
        () =>
          new Promise<AuthSession>((resolve) => {
            resolveLogin = resolve;
          })
      ),
      logout: jest.fn(async () => {}),
      getCurrentSession: jest.fn(async () => null),
      supportsPasswordReset: () => true,
    };

    const tree = await renderWithProviders(<LoginScreen repository={pendingRepo} />, 'light');
    expect(tree.getByTestId('login-forgot-password')).toBeTruthy();

    await fireEvent.changeText(tree.getByTestId('login-identifier-input'), 'st1001');
    await fireEvent.changeText(tree.getByTestId('login-password-input'), 'pass1234');
    await fireEvent.press(tree.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(tree.getByText('Signing In...')).toBeTruthy();
    });

    resolveLogin({
      accessToken: 'real-token',
      user: {
        id: '1',
        fullName: 'Ananya Rao',
        email: 'ananya@hellocampus.edu',
        role: 'student',
        department: 'CSE',
      },
    });

    await waitFor(() => {
      expect(useSessionStore.getState().session?.accessToken).toBe('real-token');
    });
  });

  it('stays on Login (never navigates to Home or sets session) when backend is unavailable on RootNavigator', async () => {
    useUiStore.setState({ isOnboardingDismissed: true });
    const tree = await renderWithProviders(<RootNavigator />, 'light');

    expect(tree.getByTestId('login-screen')).toBeTruthy();
    await fireEvent.changeText(
      tree.getByTestId('login-identifier-input'),
      'ananya@hellocampus.edu'
    );
    await fireEvent.changeText(tree.getByTestId('login-password-input'), 'secret123');
    await fireEvent.press(tree.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(tree.getByTestId('login-error-banner')).toBeTruthy();
    });
    expect(tree.getByText('Server not connected')).toBeTruthy();
    expect(useSessionStore.getState().session).toBeNull();
    expect(tree.getByTestId('login-screen')).toBeTruthy();
    expect(tree.queryByTestId('student-home-screen')).toBeNull();
    expect(tree.queryByTestId('faculty-home-screen')).toBeNull();
  });

  it('sends only one login request when Sign In is double-tapped', async () => {
    let resolveLogin!: (value: AuthSession) => void;
    const pendingRepo: AuthRepository = {
      login: jest.fn(
        () =>
          new Promise<AuthSession>((resolve) => {
            resolveLogin = resolve;
          })
      ),
      logout: jest.fn(async () => {}),
      getCurrentSession: jest.fn(async () => null),
      supportsPasswordReset: () => false,
    };

    const tree = await renderWithProviders(<LoginScreen repository={pendingRepo} />, 'light');
    await fireEvent.changeText(tree.getByTestId('login-identifier-input'), 'st1001');
    await fireEvent.changeText(tree.getByTestId('login-password-input'), 'pass1234');

    const submitBtn = tree.getByTestId('login-submit-button');
    // Rapid synchronous double-tap + extra tap while in-flight
    await fireEvent.press(submitBtn);
    await fireEvent.press(submitBtn);
    await fireEvent.press(submitBtn);

    expect(pendingRepo.login).toHaveBeenCalledTimes(1);

    resolveLogin({
      accessToken: 'real-token',
      user: {
        id: '1',
        fullName: 'Ananya Rao',
        email: 'ananya@hellocampus.edu',
        role: 'student',
        department: 'CSE',
      },
    });
    await waitFor(() => {
      expect(useSessionStore.getState().session?.accessToken).toBe('real-token');
    });
  });
});
