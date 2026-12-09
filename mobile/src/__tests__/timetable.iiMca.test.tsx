import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import type {
  TimetableConfig,
  TimetableRepository,
  TimetableSlotItem,
} from '../repositories/types';
import { StudentTimetableScreen } from '../screens/student/StudentTimetableScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

describe('Mobile Timetable 7-Period & II MCA Compatibility', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('renders 7 periods with P7=55m, Break divider, spans, and empty slots without courseCode', async () => {
    const sevenPeriodConfig: TimetableConfig = {
      dayOrderCycleLength: 6,
      periods: [
        { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
        { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
        { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
        { periodNumber: 4, startTime: '11:50', endTime: '12:40' },
        { periodNumber: 5, startTime: '12:40', endTime: '13:30' },
        { periodNumber: 6, startTime: '13:30', endTime: '14:20' },
        { periodNumber: 7, startTime: '14:20', endTime: '15:15' },
      ],
      breaks: [
        {
          afterPeriod: 3,
          label: 'Break',
          durationLabel: '20 min',
          startTime: '11:30',
          endTime: '11:50',
        },
      ],
    };
    const repo: TimetableRepository = {
      getTodayDayOrder: jest.fn(async () => ({ dayOrder: 3, dateIso: '2026-12-03T09:00:00Z' })),
      getTimetableConfig: jest.fn(async () => sevenPeriodConfig),
      getSlotsForDayOrder: jest.fn(async (dayOrder) => {
        if (dayOrder === 3) {
          const dayThreeSlots: readonly TimetableSlotItem[] = [
            {
              id: 'm3-1',
              dayOrder: 3,
              periodNumber: 1,
              periodSpan: 3,
              startTime: '09:00',
              endTime: '11:30',
              courseTitle: 'Major Project',
              room: 'Lab',
              facultyInitials: ['JK'],
              slotType: 'project',
            },
            {
              id: 'm3-4',
              dayOrder: 3,
              periodNumber: 4,
              periodSpan: 2,
              startTime: '11:50',
              endTime: '13:30',
              courseTitle: 'Major Project',
              room: 'Lab',
              facultyInitials: ['PR'],
              slotType: 'project',
            },
            {
              id: 'm3-7',
              dayOrder: 3,
              periodNumber: 7,
              periodSpan: 1,
              startTime: '14:20',
              endTime: '15:15',
              courseTitle: 'Major Project',
              room: 'Lab',
              facultyInitials: ['PR'],
              slotType: 'project',
            },
          ];
          return dayThreeSlots;
        }
        return [];
      }),
    };

    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false, gcTime: 0 },
      },
    });
    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <QueryClientProvider client={client}>
          <ThemeProvider initialMode="light">
            <ToastProvider>
              <NavigationContainer>
                <StudentTimetableScreen repository={repo} overrideCurrentPeriod={7} />
              </NavigationContainer>
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    );

    await waitFor(() => expect(tree.getByTestId('timetable-day-view')).toBeTruthy());
    expect(tree.getByText('Break')).toBeTruthy();
    expect(tree.getByText('20 min · 11:30 AM–11:50 AM')).toBeTruthy();
    expect(tree.getByText('P7')).toBeTruthy();
    expect(tree.getByText('2:20 PM – 3:15 PM')).toBeTruthy();
  });
});
