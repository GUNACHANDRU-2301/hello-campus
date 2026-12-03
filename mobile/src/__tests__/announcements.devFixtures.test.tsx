import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { getDevAnnouncementsSample } from '../features/announcements/devFixtures';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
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
          <ToastProvider>
            <NavigationContainer>{ui}</NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 9: Announcements dev-only fixtures release guard', () => {
  const originalDev = __DEV__;

  afterEach(() => {
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = originalDev;
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('returns null when __DEV__ is false and shows no Sample data badge', async () => {
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
    useUiStore.setState({ devSampleDataEnabled: true });

    expect(getDevAnnouncementsSample()).toBeNull();

    const tree = await wrap(<AnnouncementsScreen />);
    await waitFor(() => expect(tree.getByTestId('announcements-error')).toBeTruthy());
    expect(tree.queryByTestId('sample-data-badge')).toBeNull();
    await tree.unmount();
  });

  it('shows labeled Sample data badge and generic sample bulletins only when __DEV__ and toggle are enabled', async () => {
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = true;
    useUiStore.setState({ devSampleDataEnabled: true });

    const sample = getDevAnnouncementsSample();
    expect(sample).not.toBeNull();
    expect(sample?.announcements.some((a) => a.isPinned)).toBe(true);
    expect(new Set(sample?.announcements.map((a) => a.priority))).toEqual(
      new Set(['normal', 'important', 'urgent'])
    );

    const tree = await wrap(<AnnouncementsScreen />);
    await waitFor(() => expect(tree.getByTestId('announcements-list')).toBeTruthy());
    expect(tree.getByTestId('sample-data-badge')).toBeTruthy();
    expect(tree.getByText('Sample Pinned Academic Bulletin')).toBeTruthy();
    await tree.unmount();
  });
});
