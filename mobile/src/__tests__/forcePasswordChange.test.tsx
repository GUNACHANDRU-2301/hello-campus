import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { RootNavigator } from '../navigation/RootNavigator';
import type { AuthRepository, AuthSession } from '../repositories/types';
import { ForcePasswordChangeScreen } from '../screens/auth/ForcePasswordChangeScreen';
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

describe('Mobile Forced Initial Password Rotation Flow', () => {
  beforeEach(() => {
    useUiStore.setState({ isOnboardingDismissed: true, devSampleDataEnabled: false });
    useSessionStore.setState({ session: null, isDevPreview: false });
  });

  it('routes sessions with mustRotatePassword=true to "Set a new password" screen in RootNavigator', async () => {
    useSessionStore.getState().setSession({
      accessToken: 'temp-tok',
      user: {
        id: 'u1',
        fullName: 'Sam Student',
        email: 'student1.demo@campus.edu',
        rollOrStaffId: 'DEMO2601',
        role: 'student',
        department: 'Computer Science',
        mustRotatePassword: true,
      },
    });

    const tree = await wrap(<RootNavigator />);
    expect(tree.getByTestId('force-password-screen')).toBeTruthy();
    expect(tree.getByText('Set a new password')).toBeTruthy();
    expect(tree.queryByTestId('student-home-screen')).toBeNull();
  });

  it('never clears session rotation flag on failure and continues on server confirmation', async () => {
    useSessionStore.getState().setSession({
      accessToken: 'temp-tok',
      user: {
        id: 'u1',
        fullName: 'Sam Student',
        email: 'student1.demo@campus.edu',
        rollOrStaffId: 'DEMO2601',
        role: 'student',
        department: 'Computer Science',
        mustRotatePassword: true,
      },
    });

    const nextSession: AuthSession = {
      accessToken: 'rotated-tok',
      user: {
        id: 'u1',
        fullName: 'Sam Student',
        email: 'student1.demo@campus.edu',
        rollOrStaffId: 'DEMO2601',
        role: 'student',
        department: 'Computer Science',
        mustRotatePassword: false,
      },
    };
    const changePassword = jest
      .fn()
      .mockRejectedValueOnce(new Error('New password must not match your date of birth'))
      .mockResolvedValueOnce(undefined);
    const login = jest.fn().mockResolvedValueOnce(nextSession);

    const repo: AuthRepository = {
      login,
      logout: jest.fn(async () => undefined),
      getCurrentSession: jest.fn(async () => null),
      supportsPasswordReset: () => false,
      changePassword,
    };

    const tree = await wrap(<ForcePasswordChangeScreen repository={repo} />);

    // Failure keeps user on screen with error banner and mustRotatePassword still true
    await fireEvent.changeText(tree.getByTestId('force-pw-current-input'), '14052004');
    await fireEvent.changeText(tree.getByTestId('force-pw-new-input'), 'StudentStrong1');
    await fireEvent.changeText(tree.getByTestId('force-pw-confirm-input'), 'StudentStrong1');
    await fireEvent.press(tree.getByTestId('force-pw-submit-button'));

    await waitFor(() => expect(tree.getByTestId('force-pw-error-banner')).toBeTruthy());
    expect(useSessionStore.getState().session?.user.mustRotatePassword).toBe(true);

    // Server confirmation calls changePassword + login and clears mustRotatePassword
    await fireEvent.press(tree.getByTestId('force-pw-submit-button'));
    await waitFor(() => {
      expect(useSessionStore.getState().session?.user.mustRotatePassword).toBe(false);
    });
    expect(useSessionStore.getState().session?.accessToken).toBe('rotated-tok');
    expect(login).toHaveBeenCalledWith('student1.demo@campus.edu', 'StudentStrong1');
  });
});
