import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button, ToastProvider } from '../components';
import type { AttendanceRepository, FacultyRepository } from '../repositories/types';
import { FacultyAttendanceScreen } from '../screens/faculty/FacultyAttendanceScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

const Stack = createNativeStackNavigator();

function createMockRepos() {
  const facultyRepository: FacultyRepository = {
    getTodaySchedule: jest.fn(async () => ({
      dayOrder: 1,
      dateIso: '2026-12-01T09:00:00Z',
      classes: [
        {
          id: 'sess-1',
          dayOrder: 1,
          periodNumber: 1,
          startTime: '09:00',
          endTime: '09:50',
          courseCode: 'SUB101',
          courseTitle: 'Subject A',
          room: 'Room 101',
        },
        {
          id: 'sess-2',
          dayOrder: 1,
          periodNumber: 2,
          startTime: '09:50',
          endTime: '10:40',
          courseCode: 'SUB102',
          courseTitle: 'Subject B',
          room: 'Room 102',
        },
      ],
    })),
    getPendingReviews: jest.fn(async () => []),
  };

  const attendanceRepository: AttendanceRepository = {
    getStudentOverview: jest.fn(),
    getSessionRoster: jest.fn(async (sessionId) => ({
      sessionId,
      editableUntilIso: '2026-12-01T20:00:00Z',
      rows:
        sessionId === 'sess-2'
          ? [
              {
                studentId: 's3',
                rollNumber: 'ROLL003',
                fullName: 'Student 3',
                status: 'absent' as const,
              },
            ]
          : [
              {
                studentId: 's1',
                rollNumber: 'ROLL001',
                fullName: 'Student 1',
                status: 'absent' as const,
              },
            ],
    })),
    submitSessionAttendance: jest.fn(async () => undefined),
  };

  return { facultyRepository, attendanceRepository };
}

describe('Phase D Screen 6: Faculty Attendance Unsaved-Changes Guard', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('guards switching sessions and screen navigation when attendance changes are unsaved', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { facultyRepository, attendanceRepository } = createMockRepos();

    function HomeStub({ navigation }: { navigation: { navigate: (name: string) => void } }) {
      return (
        <View testID="home-stub">
          <Button label="Open Attendance" onPress={() => navigation.navigate('MarkAttendance')} />
        </View>
      );
    }

    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false, gcTime: 0 },
      },
    });

    const navRef = createNavigationContainerRef();

    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={client}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <NavigationContainer ref={navRef}>
                <Stack.Navigator>
                  <Stack.Screen name="HomeStub" component={HomeStub} />
                  <Stack.Screen name="MarkAttendance">
                    {() => (
                      <FacultyAttendanceScreen
                        facultyRepository={facultyRepository}
                        attendanceRepository={attendanceRepository}
                      />
                    )}
                  </Stack.Screen>
                </Stack.Navigator>
              </NavigationContainer>
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(tree.getByText('Open Attendance'));
    await waitFor(() => {
      expect(tree.getByTestId('roster-row-s1')).toBeTruthy();
    });

    await fireEvent.press(tree.getByTestId('mark-all-present-btn'));
    expect(tree.getByTestId('attendance-unsaved-badge')).toBeTruthy();

    // Attempt to switch session pill while dirty -> triggers confirmation alert
    await fireEvent.press(tree.getByTestId('attendance-session-pill-sess-2'));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(tree.getByTestId('roster-row-s1')).toBeTruthy();

    // Trigger "Discard" on Alert and verify switch to sess-2 proceeds
    const buttons = alertSpy.mock.calls[0]?.[2];
    const discardBtn = buttons?.find((b) => b.text === 'Discard');
    await act(async () => {
      discardBtn?.onPress?.();
    });

    await waitFor(() => {
      expect(tree.getByTestId('roster-row-s3')).toBeTruthy();
    });

    // Make dirty again, verify navigation back is blocked & prompts Alert until discarded/submitted
    await fireEvent.press(tree.getByTestId('mark-all-present-btn'));
    expect(tree.getByTestId('attendance-unsaved-badge')).toBeTruthy();
    await act(async () => {
      navRef.goBack();
    });
    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledTimes(2);
    });
    expect(tree.getByTestId('faculty-attendance-screen')).toBeTruthy();

    // After submitting via repository, unsaved badge clears and leaving works freely
    await fireEvent.press(tree.getByTestId('submit-attendance-btn'));
    await waitFor(() => {
      expect(tree.getByTestId('attendance-submit-success')).toBeTruthy();
    });
    expect(tree.queryByTestId('attendance-unsaved-badge')).toBeNull();
    await act(async () => {
      navRef.goBack();
    });
    await waitFor(() => {
      expect(tree.getByTestId('home-stub')).toBeTruthy();
    });
  });
});
