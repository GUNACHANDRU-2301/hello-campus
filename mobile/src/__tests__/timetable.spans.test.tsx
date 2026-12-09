import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { TimetableDayView } from '../features/timetable/TimetableDayView';
import type { TimetableConfig, TimetableRepository } from '../repositories/types';
import { StudentTimetableScreen } from '../screens/student/StudentTimetableScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderTimetable(props: {
  repository: TimetableRepository;
  overrideCurrentPeriod?: number | null;
}) {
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
              <StudentTimetableScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Timetable spans, free slots, backend TimetableConfig, and empty-safe breaks', () => {
  beforeEach(() => {
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('renders multi-period spans, multiple faculty initials, slot types, and free slots', async () => {
    const repo: TimetableRepository = {
      getTodayDayOrder: jest.fn(async () => ({ dayOrder: 1, dateIso: '2026-12-01T12:15:00Z' })),
      getSlotsForDayOrder: jest.fn(async (dayOrder) =>
        dayOrder === 1
          ? [
              {
                id: 'p1',
                dayOrder: 1,
                periodNumber: 1,
                startTime: '09:00',
                endTime: '09:50',
                courseCode: 'FREE',
                courseTitle: 'Free Slot',
                subject: 'Free Slot',
                room: '—',
                slotType: 'free' as const,
              },
              {
                id: 'p4-span',
                dayOrder: 1,
                periodNumber: 4,
                periodSpan: 3,
                startTime: '11:50',
                endTime: '14:20',
                courseCode: 'SUB104',
                courseTitle: 'Subject D',
                subject: 'Subject D',
                room: 'Lab 2',
                facultyInitials: ['F1', 'F2'],
                slotType: 'project' as const,
              },
            ]
          : []
      ),
    };

    const tree = await renderTimetable({ repository: repo, overrideCurrentPeriod: 5 });
    await waitFor(() => {
      expect(tree.getByTestId('timetable-day-view')).toBeTruthy();
    });

    expect(tree.getByText('Free Slot')).toBeTruthy();
    expect(tree.getByText('Free')).toBeTruthy();
    expect(tree.getByText('P4–P6')).toBeTruthy();
    expect(tree.getByText('11:50 AM – 2:20 PM')).toBeTruthy();
    expect(tree.getByText('Subject D')).toBeTruthy();
    expect(tree.getByText('Project')).toBeTruthy();
    expect(tree.getByText('F1 · F2')).toBeTruthy();
    expect(tree.getByText('Live')).toBeTruthy();

    await fireEvent.press(tree.getByLabelText('Week'));
    expect(tree.getByText(/P4–P6 · SUB104 — Subject D \(F1 · F2\)/)).toBeTruthy();
  });

  it('uses backend-supplied TimetableConfig cycle, period times, and breaks over temporary defaults', async () => {
    const customConfig: TimetableConfig = {
      dayOrderCycleLength: 5,
      periods: [
        { periodNumber: 1, startTime: '08:30', endTime: '09:15' },
        { periodNumber: 2, startTime: '09:15', endTime: '10:00' },
        { periodNumber: 3, startTime: '10:15', endTime: '11:00' },
        { periodNumber: 4, startTime: '11:00', endTime: '11:45' },
      ],
      breaks: [
        {
          afterPeriod: 2,
          label: 'Short Break',
          durationLabel: '15 min',
          startTime: '10:00',
          endTime: '10:15',
        },
      ],
    };

    const repo: TimetableRepository = {
      getTodayDayOrder: jest.fn(async () => ({ dayOrder: 1, dateIso: '2026-12-01T08:45:00Z' })),
      getTimetableConfig: jest.fn(async () => customConfig),
      getSlotsForDayOrder: jest.fn(async (dayOrder) =>
        dayOrder === 1
          ? [
              {
                id: 'cfg-p1',
                dayOrder: 1,
                periodNumber: 1,
                periodSpan: 2,
                startTime: '',
                endTime: '',
                courseCode: 'SUB101',
                courseTitle: 'Subject A',
                subject: 'Subject A',
                room: 'Room 101',
                facultyInitials: ['F1'],
                slotType: 'theory' as const,
              },
              {
                id: 'cfg-p3',
                dayOrder: 1,
                periodNumber: 3,
                startTime: '',
                endTime: '',
                courseCode: 'SUB102',
                courseTitle: 'Subject B',
                subject: 'Subject B',
                room: 'Room 102',
                facultyInitials: ['F2'],
                slotType: 'practical' as const,
              },
            ]
          : []
      ),
    };

    const tree = await renderTimetable({ repository: repo, overrideCurrentPeriod: null });
    await waitFor(() => {
      expect(tree.getByTestId('timetable-day-view')).toBeTruthy();
    });

    expect(tree.getByText('5-DAY CYCLE · 4 PERIODS')).toBeTruthy();
    expect(tree.queryByTestId('timetable-day-pill-6')).toBeNull();
    expect(tree.getByText('8:30 AM – 10:00 AM')).toBeTruthy();
    expect(tree.getByText('10:15 AM – 11:00 AM')).toBeTruthy();
    expect(tree.getByText('Short Break')).toBeTruthy();
    expect(tree.getByText('15 min · 10:00 AM–10:15 AM')).toBeTruthy();

    await fireEvent.press(tree.getByLabelText('Week'));
    expect(tree.getByText('8:30 AM–10:00 AM')).toBeTruthy();

    const emptyBreakTree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider initialMode="light">
          <TimetableDayView
            dayOrder={1}
            todayDayOrder={1}
            activePeriodNumber={null}
            config={customConfig}
            breakRules={[]}
            slots={[
              {
                id: 'empty-br-p2',
                dayOrder: 1,
                periodNumber: 2,
                startTime: '',
                endTime: '',
                courseCode: 'SUB103',
                courseTitle: 'Subject C',
                room: 'Room 103',
              },
            ]}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    expect(emptyBreakTree.getByText('9:15 AM – 10:00 AM')).toBeTruthy();
    expect(emptyBreakTree.queryByTestId('timetable-break-after-2')).toBeNull();
  });
});
