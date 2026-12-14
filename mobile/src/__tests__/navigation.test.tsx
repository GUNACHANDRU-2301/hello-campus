import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { CAMPUS_RULES } from '../config/campusRules';
import { RootNavigator } from '../navigation/RootNavigator';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderApp(mode: ThemeMode = 'light') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider initialMode={mode}>
          <ToastProvider>
            <RootNavigator />
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase C Navigation Shell & Role Gate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSessionStore.setState({ session: null, isDevPreview: false });
    useUiStore.setState({ isOnboardingDismissed: false });
  });

  it('starts on Auth stack (Onboarding -> Login) when unauthenticated', async () => {
    const tree = await renderApp('light');
    expect(tree.getByTestId('onboarding-screen')).toBeTruthy();

    await fireEvent.press(tree.getByTestId('onboarding-skip'));
    expect(tree.getByTestId('login-screen')).toBeTruthy();
    expect(tree.getByTestId('dev-role-switcher')).toBeTruthy();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'routes Student, Faculty, and Admin roles accurately with floating pill tab bar in %s mode',
    async (mode) => {
      useUiStore.setState({ isOnboardingDismissed: true });
      const tree = await renderApp(mode);

      // 1. Expand DEV chip & switch to Student via dev preview switcher
      await fireEvent.press(tree.getByTestId('dev-chip-toggle'));
      await fireEvent.press(tree.getByTestId('dev-role-student'));
      expect(tree.getByTestId('student-home-screen')).toBeTruthy();

      // Verify lime active indicator on active tab & navigate to Timetable without haptic vibration
      const homeTab = tree.getByTestId('tab-StudentHomeTab');
      expect(homeTab.props.style).toEqual(
        expect.arrayContaining([expect.objectContaining({ backgroundColor: '#B8F500' })])
      );

      await fireEvent.press(tree.getByTestId('tab-TimetableTab'));
      expect(Haptics.selectionAsync).not.toHaveBeenCalled();
      expect(Haptics.impactAsync).not.toHaveBeenCalled();
      expect(tree.getByTestId('student-timetable-screen')).toBeTruthy();

      // 2. Expand DEV chip & switch to Faculty via dev preview switcher
      await fireEvent.press(tree.getAllByTestId('dev-chip-toggle')[0]!);
      await fireEvent.press(tree.getByTestId('dev-role-faculty'));
      expect(tree.getByTestId('faculty-home-screen')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('tab-FacultyAttendanceTab'));
      expect(tree.getByTestId('faculty-attendance-screen')).toBeTruthy();

      // 3. Expand DEV chip & switch to Admin -> "Please use the web portal"
      await fireEvent.press(tree.getAllByTestId('dev-chip-toggle')[0]!);
      await fireEvent.press(tree.getByTestId('dev-role-admin'));
      expect(tree.getByTestId('admin-web-portal-screen')).toBeTruthy();
      expect(tree.getByText(CAMPUS_RULES.adminWebPortalLabel)).toBeTruthy();

      // 4. Sign out returns to Auth stack
      await fireEvent.press(tree.getByText('Sign Out'));
      expect(tree.getByTestId('login-screen')).toBeTruthy();
    }
  );

  it('hides dev preview switcher and blocks setDevPreviewRole when __DEV__ is false', async () => {
    const globalWithDev = globalThis as unknown as { __DEV__: boolean };
    const originalDev = globalWithDev.__DEV__;
    globalWithDev.__DEV__ = false;

    try {
      useUiStore.setState({ isOnboardingDismissed: true });
      useSessionStore.getState().setDevPreviewRole('student');
      expect(useSessionStore.getState().session).toBeNull();

      const tree = await renderApp('light');
      expect(tree.queryByTestId('dev-role-switcher')).toBeNull();
    } finally {
      globalWithDev.__DEV__ = originalDev;
    }
  });
});
