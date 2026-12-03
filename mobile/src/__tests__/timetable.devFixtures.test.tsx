import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { getDevTimetableSample } from '../features/timetable/devFixtures';
import { StudentTimetableScreen } from '../screens/student/StudentTimetableScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderTimetable() {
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
              <StudentTimetableScreen />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 5: TimetableScreen Dev Fixtures & Release Guard', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('toggles dev-only Sample data preview when __DEV__ is true, and blocks it when __DEV__ is false', async () => {
    const devTree = await renderTimetable();
    await waitFor(() => {
      expect(devTree.getByTestId('timetable-error')).toBeTruthy();
    });

    await fireEvent.press(devTree.getByTestId('dev-chip-toggle'));
    await fireEvent.press(devTree.getByTestId('dev-sample-data-toggle'));
    await waitFor(() => {
      expect(devTree.getByTestId('sample-data-badge')).toBeTruthy();
    });
    expect(devTree.getByTestId('timetable-day-view')).toBeTruthy();
    expect(devTree.getByText('Live')).toBeTruthy();
    await devTree.unmount();

    const globalWithDev = globalThis as unknown as { __DEV__: boolean };
    const originalDev = globalWithDev.__DEV__;
    globalWithDev.__DEV__ = false;

    try {
      expect(getDevTimetableSample()).toBeNull();
      useUiStore.getState().setDevSampleDataEnabled(true);
      expect(useUiStore.getState().devSampleDataEnabled).toBe(false);

      const prodTree = await renderTimetable();
      await waitFor(() => {
        expect(prodTree.getByTestId('timetable-error')).toBeTruthy();
      });
      expect(prodTree.queryByTestId('dev-role-switcher')).toBeNull();
      expect(prodTree.queryByTestId('dev-sample-data-toggle')).toBeNull();
      expect(prodTree.queryByTestId('sample-data-badge')).toBeNull();
      expect(prodTree.queryByTestId('timetable-day-view')).toBeNull();
    } finally {
      globalWithDev.__DEV__ = originalDev;
    }
  });
});
