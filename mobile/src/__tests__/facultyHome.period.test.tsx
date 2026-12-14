import { render, within } from '@testing-library/react-native';
import React from 'react';

import * as tokenStorage from '../api/tokenStorage';
import { detectCurrentPeriodNumber } from '../features/timetable/useTimetableData';
import { FacultyHomeDashboardSections } from '../features/faculty/home/FacultyHomeDashboardSections';
import type { FacultyHomePayload } from '../features/faculty/home/devFixtures';
import { realFacultyRepository } from '../repositories/timetableApiRepository';
import { ThemeProvider } from '../theme';

describe('Faculty home current period', () => {
  it('highlights the clock-matching period rather than the first listed class', async () => {
    const classes = [
      {
        id: 'early-slot',
        dayOrder: 1,
        periodNumber: 1,
        startTime: '08:00',
        endTime: '09:00',
        courseTitle: 'Earlier Class',
        room: 'R1',
      },
      {
        id: 'current-slot',
        dayOrder: 1,
        periodNumber: 4,
        startTime: '10:00',
        endTime: '11:00',
        courseTitle: 'Current Class',
        room: 'R4',
      },
    ] as const;
    const config = {
      dayOrderCycleLength: 6,
      periods: [
        { periodNumber: 1, startTime: '08:00', endTime: '09:00' },
        { periodNumber: 4, startTime: '10:00', endTime: '11:00' },
      ],
      breaks: [],
    };
    const currentPeriodNumber = detectCurrentPeriodNumber(
      classes,
      new Date('2026-12-01T10:30:00+05:30'),
      config
    );
    const data: FacultyHomePayload = {
      dayOrder: 1,
      dateIso: '2026-12-01',
      classes,
      pendingReviews: [],
      todaySessions: [],
      lowAttendanceStudents: [],
      announcements: [],
    };
    const tree = await render(
      <ThemeProvider initialMode="light">
        <FacultyHomeDashboardSections
          data={data}
          visibleClasses={classes}
          currentPeriodNumber={currentPeriodNumber}
          totalPendingSubmissions={0}
          onMarkAttendance={jest.fn()}
          onNewAssignment={jest.fn()}
          onUploadMaterial={jest.fn()}
          onPostNotice={jest.fn()}
          onOpenClasses={jest.fn()}
          onOpenAssignments={jest.fn()}
          onOpenAnnouncements={jest.fn()}
        />
      </ThemeProvider>
    );

    expect(currentPeriodNumber).toBe(4);
    expect(within(tree.getByTestId('faculty-class-slot-current-slot')).getByText('Live')).toBeTruthy();
    expect(within(tree.getByTestId('faculty-class-slot-early-slot')).queryByText('Live')).toBeNull();
  });

  it('maps grouped pending reviews without NaN counts or duplicate assignment keys', async () => {
    const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
    const originalFetch = globalThis.fetch;
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.50:4000';
    jest.spyOn(tokenStorage, 'getAccessToken').mockResolvedValue('tok-live');
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        pendingReviews: [
          { assignmentId: 'a1', classId: 'c1', classCode: 'A1', title: 'Lab 1', pendingCount: 3, totalCount: 10, dueAtIso: '2026-12-15T10:00:00Z' },
          { assignmentId: 'a1', classId: 'c1', classCode: 'A1', title: 'Lab 1', pendingCount: 3, totalCount: 10, dueAtIso: '2026-12-15T10:00:00Z' },
          { assignmentId: 'a2', classId: 'c2', classCode: 'B1', title: 'Lab 2', pendingCount: 'bad', totalCount: undefined },
        ],
      }),
    })) as unknown as typeof fetch;
    try {
      const rows = await realFacultyRepository.getPendingReviews();
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({ assignmentId: 'a1', pendingCount: 3, totalCount: 10 });
      expect(rows[1]).toMatchObject({ assignmentId: 'a2', pendingCount: 0, totalCount: 0 });
    } finally {
      process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
      globalThis.fetch = originalFetch;
      jest.restoreAllMocks();
    }
  });
});
