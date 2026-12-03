import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import {
  AnnouncementCard,
  AssignmentCard,
  AttendanceRing,
  AttendanceStatusToggle,
  Banner,
  Card,
  DayOrderPill,
  EmptyState,
  ErrorState,
  MaterialItem,
  NotificationItem,
  OfflineBanner,
  SkeletonCard,
  StatTile,
  TimetableSlot,
} from '../components';
import { getDayOrderLabels } from '../config/campusRules';
import { ThemeProvider, type ThemeMode } from '../theme';

describe('Surfaces, Feedback & Domain Components (Light & Dark Themes)', () => {
  it.each<ThemeMode>(['light', 'dark'])(
    'renders feedback states and domain components accurately in %s mode',
    async (mode) => {
      const onRetry = jest.fn();
      const onStatusChange = jest.fn();
      const onOpenMaterial = jest.fn();

      const tree = await render(
        <ThemeProvider initialMode={mode}>
          <Card variant="elevated">
            <Banner tone="info" title="Notice" message="Lab moved to LH-101" />
          </Card>
          <OfflineBanner onRetry={onRetry} testID="offline-banner" />
          <SkeletonCard testID="skeleton-card" />
          <EmptyState title="Empty" message="No items found" />
          <ErrorState message="Failed to fetch" onRetry={onRetry} testID="error-state" />

          {getDayOrderLabels().map((_, idx) => (
            <DayOrderPill key={idx + 1} dayOrder={idx + 1} isToday={idx === 0} />
          ))}

          <TimetableSlot
            periodNumber={1}
            startTime="09:00"
            endTime="09:50"
            courseCode="CS301"
            courseTitle="Algorithms"
            room="LH-202"
            isCurrent
          />
          <AttendanceRing percentage={68} attended={34} total={50} testID="ring-low" />
          <AttendanceRing percentage={85} attended={34} total={40} testID="ring-ok" />
          <AttendanceStatusToggle value="present" onChange={onStatusChange} testID="att-toggle" />
          <AssignmentCard
            dueLabel="Due tomorrow"
            item={{
              id: '1',
              courseCode: 'CS301',
              courseTitle: 'Algorithms',
              title: 'Graph Traversal Lab',
              description: 'BFS/DFS',
              dueAtIso: '2026-12-01T17:00:00Z',
              status: 'pending',
            }}
          />
          <MaterialItem
            dateLabel="Nov 30"
            onOpen={onOpenMaterial}
            item={{
              id: 'm1',
              courseCode: 'CS301',
              courseTitle: 'Algorithms',
              title: 'Lecture 5 Notes',
              fileType: 'pdf',
              sizeLabel: '1.2 MB',
              uploadedAtIso: '2026-11-30T08:00:00Z',
              downloadUrl: 'https://example.edu/notes.pdf',
            }}
          />
          <AnnouncementCard
            timeLabel="1h ago"
            item={{
              id: 'n1',
              title: 'Exam Timetable Released',
              body: 'View updated schedule',
              category: 'exam',
              priority: 'high',
              publishedAtIso: '2026-11-30T09:00:00Z',
              isUnread: true,
            }}
          />
          <StatTile label="ATTENDANCE" value="85%" tone="darkAccent" />
          <NotificationItem
            title="Class Reminder"
            body="CS301 in 10 mins"
            timeLabel="Now"
            isUnread
          />
        </ThemeProvider>
      );

      expect(tree.getByText('Day 6')).toBeTruthy();
      expect(tree.getByText('Below 75%')).toBeTruthy();
      expect(tree.getByText('On track')).toBeTruthy();
      expect(tree.getByText('Live')).toBeTruthy();

      await fireEvent.press(tree.getByText('Try again'));
      expect(onRetry).toHaveBeenCalledTimes(1);

      await fireEvent.press(tree.getByLabelText('Absent'));
      expect(onStatusChange).toHaveBeenCalledWith('absent');

      await fireEvent.press(tree.getByLabelText('Open Lecture 5 Notes'));
      expect(onOpenMaterial).toHaveBeenCalledTimes(1);
    }
  );
});
