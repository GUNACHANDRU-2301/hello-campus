import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { RootNavigator } from '../navigation/RootNavigator';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { AuthRepository } from '../repositories/types';
import { ProfileSettingsScreen } from '../screens/shared/ProfileSettingsScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode="light">
          <ToastProvider>{ui}</ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 10: Change Password & Fail-Safe Logout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ isOnboardingDismissed: true, devSampleDataEnabled: false });
    useSessionStore.getState().setSession({
      accessToken: 'real-tok',
      user: {
        id: 'u1',
        fullName: 'Ananya Rao',
        email: 'ananya@hellocampus.edu',
        role: 'student',
        department: 'CSE',
      },
    });
  });

  it('validates password form, confirms via AuthRepository.changePassword, and never fakes success on failure', async () => {
    const changePassword = jest
      .fn()
      .mockRejectedValueOnce(new BackendNotConnectedError())
      .mockResolvedValueOnce(undefined);

    const authRepo: AuthRepository = {
      login: jest.fn(),
      logout: jest.fn(async () => undefined),
      getCurrentSession: jest.fn(async () => null),
      supportsPasswordReset: () => false,
      changePassword,
    };

    const tree = await wrap(
      <NavigationContainer>
        <ProfileSettingsScreen authRepository={authRepo} />
      </NavigationContainer>
    );

    // Client validation check
    await fireEvent.press(tree.getByTestId('change-pw-submit-btn'));
    expect(tree.getByText('Enter your current password.')).toBeTruthy();
    expect(tree.getByText('New password must be at least 8 characters.')).toBeTruthy();

    await fireEvent.changeText(tree.getByTestId('change-pw-current-input'), 'OldPass123');
    await fireEvent.changeText(tree.getByTestId('change-pw-new-input'), 'NewPass123');
    await fireEvent.changeText(tree.getByTestId('change-pw-confirm-input'), 'Mismatch1');
    await fireEvent.press(tree.getByTestId('change-pw-submit-btn'));
    expect(tree.getByText('Passwords do not match.')).toBeTruthy();

    // Matching passwords -> failed repo never shows success
    await fireEvent.changeText(tree.getByTestId('change-pw-confirm-input'), 'NewPass123');
    await fireEvent.press(tree.getByTestId('change-pw-submit-btn'));
    await waitFor(() => expect(tree.getByTestId('change-pw-error')).toBeTruthy());
    expect(tree.queryByTestId('change-pw-success')).toBeNull();

    // Confirmed repo updates password cleanly
    await fireEvent.press(tree.getByTestId('change-pw-submit-btn'));
    await waitFor(() => expect(tree.getByTestId('change-pw-success')).toBeTruthy());
    expect(changePassword).toHaveBeenCalledWith({
      currentPassword: 'OldPass123',
      newPassword: 'NewPass123',
    });
  });

  it('logs out cleanly when backend unreachable: clears session, removes tokens, notifies user, and navigates to LoginScreen', async () => {
    const logout = jest.fn(async () => {
      throw new BackendNotConnectedError();
    });
    const onLoggedOut = jest.fn();
    const authRepo: AuthRepository = {
      login: jest.fn(),
      logout,
      getCurrentSession: jest.fn(async () => null),
      supportsPasswordReset: () => false,
    };

    const settingsTree = await wrap(
      <NavigationContainer>
        <ProfileSettingsScreen authRepository={authRepo} onLoggedOut={onLoggedOut} />
      </NavigationContainer>
    );
    await fireEvent.press(settingsTree.getByTestId('profile-sign-out-btn'));
    await waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(useSessionStore.getState().session).toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('hello_campus.access_token');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('hello_campus.refresh_token');
    expect(AsyncStorage.multiRemove).toHaveBeenCalledWith(['hello_campus.cached_profile']);
    expect(settingsTree.getByTestId('logout-notice-banner')).toBeTruthy();
    await settingsTree.unmount();

    // Verify RootNavigator lands cleanly on LoginScreen after logout from More -> ProfileSettings
    useSessionStore.getState().setSession({
      accessToken: 'real-tok',
      user: {
        id: 'u1',
        fullName: 'Ananya Rao',
        email: 'ananya@hellocampus.edu',
        role: 'student',
        department: 'CSE',
      },
    });
    const navTree = await wrap(<RootNavigator />);
    await fireEvent.press(navTree.getByTestId('tab-MoreTab'));
    await fireEvent.press(navTree.getByText('Profile & Settings'));
    await fireEvent.press(navTree.getByTestId('profile-sign-out-btn'));
    await waitFor(() => expect(navTree.getByTestId('login-screen')).toBeTruthy());
    expect(useSessionStore.getState().session).toBeNull();
  });
});
