import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { FacultyHomeScreen } from '../screens/faculty/FacultyHomeScreen';
import { StudentHomeScreen } from '../screens/student/StudentHomeScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 12 },
};

function renderWithProviders(ui: React.ReactElement) {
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

describe('Greeting authenticity: no personal name without a real session', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({ session: null, isDevPreview: false });
  });

  it('shows neutral greeting (never "Hi, Ananya") with no session or in dev preview when Sample data is OFF, and sample name only with Sample badge ON', async () => {
    // 1. Completely unauthenticated session
    const anonTree = await renderWithProviders(<StudentHomeScreen />);
    await waitFor(() => {
      expect(anonTree.getByTestId('student-home-greeting')).toBeTruthy();
    });
    expect(anonTree.queryByText(/Ananya/i)).toBeNull();
    expect(anonTree.queryByText(/Hi,/i)).toBeNull();
    expect(anonTree.queryByTestId('sample-data-badge')).toBeNull();
    await anonTree.unmount();

    // 2. Dev role preview active (no real login), Sample data OFF
    useSessionStore.getState().setDevPreviewRole('student');
    const previewTree = await renderWithProviders(<StudentHomeScreen />);
    await waitFor(() => {
      expect(previewTree.getByTestId('student-home-greeting')).toBeTruthy();
    });
    expect(previewTree.queryByText(/Ananya/i)).toBeNull();
    expect(previewTree.queryByText(/Hi,/i)).toBeNull();
    expect(previewTree.queryByTestId('sample-data-badge')).toBeNull();

    // 3. Turn Sample data ON via expanded DEV chip -> shows generic sample name alongside Sample badge
    await fireEvent.press(previewTree.getByTestId('dev-chip-toggle'));
    await fireEvent.press(previewTree.getByTestId('dev-sample-data-toggle'));
    await waitFor(() => {
      expect(previewTree.getByTestId('sample-data-badge')).toBeTruthy();
      expect(previewTree.getByText('Hi, Student 1')).toBeTruthy();
    });
    await previewTree.unmount();
  });

  it('shows neutral greeting on FacultyHome without real session, sample name with badge when Sample ON, and real name when authenticated', async () => {
    useSessionStore.getState().setDevPreviewRole('faculty');
    const previewTree = await renderWithProviders(<FacultyHomeScreen />);
    await waitFor(() => {
      expect(previewTree.getByTestId('faculty-home-greeting')).toBeTruthy();
    });
    expect(previewTree.queryByText(/Arvind/i)).toBeNull();
    expect(previewTree.queryByText(/Welcome,/i)).toBeNull();

    await fireEvent.press(previewTree.getByTestId('dev-chip-toggle'));
    await fireEvent.press(previewTree.getByTestId('dev-sample-data-toggle'));
    await waitFor(() => {
      expect(previewTree.getByTestId('sample-data-badge')).toBeTruthy();
      expect(previewTree.getByText('Welcome, Faculty 1')).toBeTruthy();
    });
    await previewTree.unmount();

    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.getState().setSession({
      accessToken: 'real-jwt',
      user: {
        id: 'fac-real',
        fullName: 'Prof. Meera Krishnan',
        email: 'meera@hellocampus.edu',
        role: 'faculty',
        department: 'MCA',
      },
    });
    const realTree = await renderWithProviders(<FacultyHomeScreen />);
    await waitFor(() => {
      expect(realTree.getByText('Welcome, Prof. Meera Krishnan')).toBeTruthy();
    });
  });
});
