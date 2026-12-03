import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { AnnouncementItemModel, AnnouncementRepository } from '../repositories/types';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function makeAnnouncements(): readonly AnnouncementItemModel[] {
  return [
    {
      id: 'a-urgent',
      title: 'Urgent Lab Shutdown',
      body: 'Building A power check at 14:00.',
      category: 'urgent',
      priority: 'urgent',
      publishedAtIso: '2026-12-01T11:00:00Z',
      isUnread: true,
      isPinned: false,
    },
    {
      id: 'a-pinned',
      title: 'Pinned Semester Guidelines',
      body: 'Important Day-Order compliance bulletin.',
      category: 'academic',
      priority: 'important',
      publishedAtIso: '2026-11-28T09:00:00Z',
      isUnread: true,
      isPinned: true,
    },
    {
      id: 'a-normal',
      title: 'Campus Library Extended Hours',
      body: 'Open until 20:00 this week.',
      category: 'campus',
      priority: 'normal',
      publishedAtIso: '2026-11-25T08:00:00Z',
      isUnread: false,
      isPinned: false,
    },
  ];
}

function renderAnnouncements(
  props: { repository?: AnnouncementRepository; isOffline?: boolean } = {},
  mode: ThemeMode = 'light'
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode={mode}>
          <ToastProvider>
            <NavigationContainer>
              <AnnouncementsScreen {...props} roleOverride="student" />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 9: AnnouncementsScreen List & Detail', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows skeleton while loading, hides count labels, then shows error + retry without fake data', async () => {
    let rejectList!: (err: Error) => void;
    const listAnnouncements = jest.fn(
      () =>
        new Promise<readonly AnnouncementItemModel[]>((_, reject) => {
          rejectList = reject;
        })
    );
    const tree = await renderAnnouncements({
      repository: { listAnnouncements, markAsRead: jest.fn() },
    });
    expect(tree.getByTestId('announcements-skeleton')).toBeTruthy();
    expect(tree.queryByText(/UNREAD/)).toBeNull();

    await act(async () => rejectList(new BackendNotConnectedError()));
    await waitFor(() => expect(tree.getByTestId('announcements-error')).toBeTruthy());
    expect(tree.queryByText(/UNREAD/)).toBeNull();
    await fireEvent.press(tree.getByText('Try again'));
    expect(listAnnouncements).toHaveBeenCalledTimes(2);
    await act(async () => rejectList(new BackendNotConnectedError()));

    const defaultTree = await renderAnnouncements();
    await waitFor(() => expect(defaultTree.getByTestId('announcements-error')).toBeTruthy());
    expect(defaultTree.queryByTestId('announcements-list')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'sorts pinned first, filters, searches, opens detail, and confirms markAsRead in %s mode',
    async (mode) => {
      const listAnnouncements = jest.fn(async () => makeAnnouncements());
      const markAsRead = jest.fn(async () => undefined);
      const repo: AnnouncementRepository = {
        listAnnouncements,
        markAsRead,
        listNotifications: jest.fn(async () => []),
      };

      const tree = await renderAnnouncements({ repository: repo, isOffline: true }, mode);
      await waitFor(() => expect(tree.getByTestId('announcements-list')).toBeTruthy());
      expect(tree.getByTestId('announcements-offline')).toBeTruthy();

      // Pinned announcement must render first despite older timestamp
      const cardIds = (
        tree.getByTestId('announcements-list').props.children as React.ReactElement[]
      ).map((el) => (el.props as { testID?: string }).testID);
      expect(cardIds).toEqual([
        'announcement-card-a-pinned',
        'announcement-card-a-urgent',
        'announcement-card-a-normal',
      ]);

      // 48dp filter chip height + category/search filtering
      const urgentChip = tree.getByTestId('announcement-filter-urgent');
      expect(StyleSheet.flatten(urgentChip.props.style).minHeight).toBeGreaterThanOrEqual(48);
      await fireEvent.press(urgentChip);
      expect(tree.getByTestId('announcement-card-a-urgent')).toBeTruthy();
      expect(tree.queryByTestId('announcement-card-a-normal')).toBeNull();

      await fireEvent.changeText(tree.getByTestId('announcements-search-bar'), 'no-match');
      expect(tree.getByTestId('announcements-filtered-empty')).toBeTruthy();
      await fireEvent.press(tree.getByText('Clear filters'));
      expect(tree.getByTestId('announcement-card-a-pinned')).toBeTruthy();

      // Open detail and mark read via repository
      await fireEvent.press(tree.getByTestId('announcement-card-a-pinned'));
      expect(tree.getByTestId('announcement-detail-view')).toBeTruthy();
      expect(tree.getByText('Unread')).toBeTruthy();
      await fireEvent.press(tree.getByTestId('announcement-mark-read-btn'));
      await waitFor(() => expect(tree.getByTestId('announcement-mark-read-success')).toBeTruthy());
      expect(markAsRead).toHaveBeenCalledWith('a-pinned');
      expect(tree.getByText('Read')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('announcement-detail-back-btn'));
      const scroll = tree.getByTestId('announcements-scroll');
      await act(async () => scroll.props.refreshControl.props.onRefresh());
      await waitFor(() => {
        expect(listAnnouncements).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );

  it('never marks announcement read when markAsRead fails and shows EmptyState when empty', async () => {
    const repo: AnnouncementRepository = {
      listAnnouncements: jest.fn(async () => [makeAnnouncements()[0]!]),
      markAsRead: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
    };
    const tree = await renderAnnouncements({ repository: repo });
    await waitFor(() => expect(tree.getByTestId('announcement-card-a-urgent')).toBeTruthy());

    await fireEvent.press(tree.getByTestId('announcement-card-a-urgent'));
    await fireEvent.press(tree.getByTestId('announcement-mark-read-btn'));
    await waitFor(() => expect(tree.getByTestId('announcement-mark-read-error')).toBeTruthy());
    expect(tree.queryByTestId('announcement-mark-read-success')).toBeNull();
    expect(tree.getByText('Unread')).toBeTruthy();

    const emptyTree = await renderAnnouncements({
      repository: {
        listAnnouncements: jest.fn(async () => []),
        markAsRead: jest.fn(),
        listNotifications: jest.fn(async () => []),
      },
    });
    await waitFor(() => expect(emptyTree.getByTestId('announcements-empty')).toBeTruthy());
  });
});
