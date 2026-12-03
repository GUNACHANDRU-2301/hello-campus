import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { getDevFacultyHomeSample } from '../features/faculty/home/devFixtures';
import { FacultyHomeScreen } from '../screens/faculty/FacultyHomeScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderFacultyHome() {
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
          <ToastProvider>
            <NavigationContainer>
              <FacultyHomeScreen />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 4: FacultyHomeScreen Dev Fixtures & Release Guard', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({
      session: {
        accessToken: 'tok',
        user: {
          id: 'f1',
          fullName: 'Dr. Arvind Iyer',
          email: 'arvind@hellocampus.edu',
          role: 'faculty',
          department: 'CSE',
        },
      },
      isDevPreview: false,
    });
  });

  it('toggles dev-only Sample data preview when __DEV__ is true, and blocks it when __DEV__ is false', async () => {
    const devTree = await renderFacultyHome();
    await waitFor(() => {
      expect(devTree.getByTestId('faculty-home-error')).toBeTruthy();
    });

    await fireEvent.press(devTree.getByTestId('dev-chip-toggle'));
    await fireEvent.press(devTree.getByTestId('dev-sample-data-toggle'));
    await waitFor(() => {
      expect(devTree.getByTestId('sample-data-badge')).toBeTruthy();
      expect(devTree.getByTestId('faculty-home-content')).toBeTruthy();
    });
    expect(devTree.getAllByText('Sample data')).toHaveLength(2);
    await devTree.unmount();

    const globalWithDev = globalThis as unknown as { __DEV__: boolean };
    const originalDev = globalWithDev.__DEV__;
    globalWithDev.__DEV__ = false;

    try {
      expect(getDevFacultyHomeSample()).toBeNull();
      useUiStore.getState().setDevSampleDataEnabled(true);
      expect(useUiStore.getState().devSampleDataEnabled).toBe(false);

      const prodTree = await renderFacultyHome();
      await waitFor(() => {
        expect(prodTree.getByTestId('faculty-home-error')).toBeTruthy();
      });
      expect(prodTree.queryByTestId('dev-role-switcher')).toBeNull();
      expect(prodTree.queryByTestId('dev-sample-data-toggle')).toBeNull();
      expect(prodTree.queryByTestId('sample-data-badge')).toBeNull();
      expect(prodTree.queryByTestId('faculty-home-content')).toBeNull();
    } finally {
      globalWithDev.__DEV__ = originalDev;
    }
  });
});
