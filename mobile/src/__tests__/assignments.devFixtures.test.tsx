import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import {
  getDevFacultyAssignmentsSample,
  getDevStudentAssignmentsSample,
} from '../features/assignments/devFixtures';
import { FacultyAssignmentsScreen } from '../screens/faculty/FacultyAssignmentsScreen';
import { StudentAssignmentsScreen } from '../screens/student/StudentAssignmentsScreen';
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

describe('Phase D Screen 7: Assignments dev-only fixtures release guard', () => {
  const originalDev = __DEV__;

  afterEach(() => {
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = originalDev;
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('returns null from fixture helpers when __DEV__ is false and renders no sample badge', async () => {
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
    useUiStore.setState({ devSampleDataEnabled: true });

    expect(getDevStudentAssignmentsSample()).toBeNull();
    expect(getDevFacultyAssignmentsSample()).toBeNull();

    const studentTree = await wrap(<StudentAssignmentsScreen />);
    await waitFor(() => {
      expect(studentTree.getByTestId('student-assignments-error')).toBeTruthy();
    });
    expect(studentTree.queryByTestId('sample-data-badge')).toBeNull();
    await studentTree.unmount();

    const facultyTree = await wrap(<FacultyAssignmentsScreen />);
    await waitFor(() => {
      expect(facultyTree.getByTestId('faculty-assignments-error')).toBeTruthy();
    });
    expect(facultyTree.queryByTestId('sample-data-badge')).toBeNull();
    await facultyTree.unmount();
  });

  it('shows labeled Sample data badge on both screens only when __DEV__ and toggle are enabled', async () => {
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = true;
    useUiStore.setState({ devSampleDataEnabled: true });

    const studentTree = await wrap(<StudentAssignmentsScreen />);
    await waitFor(() => {
      expect(studentTree.getByTestId('student-assignments-list')).toBeTruthy();
    });
    expect(studentTree.getByTestId('sample-data-badge')).toBeTruthy();
    await studentTree.unmount();

    const facultyTree = await wrap(<FacultyAssignmentsScreen />);
    await waitFor(() => {
      expect(facultyTree.getByTestId('faculty-submissions-view')).toBeTruthy();
    });
    expect(facultyTree.getByTestId('sample-data-badge')).toBeTruthy();
    await facultyTree.unmount();
  });
});
