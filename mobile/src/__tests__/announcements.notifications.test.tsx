import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type {
  AnnouncementItemModel,
  AnnouncementRepository,
  NotificationItemModel,
  NotificationTargetKind,
  UserRole,
} from '../repositories/types';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function makeNotifications(): readonly NotificationItemModel[] {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return [
    {
      id: 'n-today-ann',
      title: 'Urgent Bulletin',
      body: 'Tap to read notice.',
      createdAtIso: now.toISOString(),
      isUnread: true,
      targetKind: 'announcement',
      targetId: 'a-1',
    },
    {
      id: 'n-yest-mat',
      title: 'Slides Posted',
      body: 'Subject A slides added.',
      createdAtIso: yesterday.toISOString(),
      isUnread: true,
      targetKind: 'materials',
    },
  ];
}

function renderHub(
  props: {
    repository?: AnnouncementRepository;
    roleOverride?: UserRole;
    onOpenRelated?: (k: NotificationTargetKind, id?: string) => void;
  } = {},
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
              <AnnouncementsScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 9: Notifications Center & Faculty Create', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'groups notifications by day, opens related item on tap, and marks all read cleanly in %s mode',
    async (mode) => {
      const announcement: AnnouncementItemModel = {
        id: 'a-1',
        title: 'Urgent Campus Update',
        body: 'Detailed bulletin content.',
        category: 'urgent',
        priority: 'urgent',
        publishedAtIso: new Date().toISOString(),
        isUnread: true,
      };
      const markAllNotificationsRead = jest.fn(async () => undefined);
      const markNotificationAsRead = jest.fn(async () => undefined);
      const onOpenRelated = jest.fn();

      const repo: AnnouncementRepository = {
        listAnnouncements: jest.fn(async () => [announcement]),
        markAsRead: jest.fn(async () => undefined),
        listNotifications: jest.fn(async () => makeNotifications()),
        markNotificationAsRead,
        markAllNotificationsRead,
      };

      const tree = await renderHub(
        { repository: repo, roleOverride: 'student', onOpenRelated },
        mode
      );
      await waitFor(() => expect(tree.getByTestId('section-notifications-chip')).toBeTruthy());

      await fireEvent.press(tree.getByTestId('section-notifications-chip'));
      expect(tree.getByTestId('notification-group-Today')).toBeTruthy();
      expect(tree.getByTestId('notification-group-Yesterday')).toBeTruthy();
      expect(tree.getByText('2 UNREAD')).toBeTruthy();

      // Tap non-announcement notification -> opens related route
      await fireEvent.press(tree.getByTestId('notification-item-n-yest-mat'));
      expect(onOpenRelated).toHaveBeenCalledWith('materials', undefined);
      await waitFor(() => expect(markNotificationAsRead).toHaveBeenCalledWith('n-yest-mat'));

      // Mark all read confirmed by repository
      await fireEvent.press(tree.getByTestId('notifications-mark-all-read-btn'));
      await waitFor(() => expect(tree.getByTestId('notifications-success-banner')).toBeTruthy());
      expect(markAllNotificationsRead).toHaveBeenCalledTimes(1);
      expect(tree.getByText('0 UNREAD')).toBeTruthy();

      // Tap announcement notification -> opens AnnouncementDetailView
      await fireEvent.press(tree.getByTestId('notification-item-n-today-ann'));
      expect(tree.getByTestId('announcement-detail-view')).toBeTruthy();
      expect(tree.getByText('Detailed bulletin content.')).toBeTruthy();
    }
  );

  it('validates and publishes faculty announcement via repository, preserving drafts on backend failure', async () => {
    const createAnnouncement = jest
      .fn()
      .mockRejectedValueOnce(new BackendNotConnectedError())
      .mockResolvedValueOnce({
        id: 'a-created',
        title: 'Midterm Briefing',
        body: 'Hall seating posted tomorrow.',
        category: 'academic',
        priority: 'important',
        publishedAtIso: new Date().toISOString(),
        isUnread: false,
        audience: 'department',
      });

    const repo: AnnouncementRepository = {
      listAnnouncements: jest.fn(async () => []),
      markAsRead: jest.fn(),
      listNotifications: jest.fn(async () => makeNotifications()),
      markAllNotificationsRead: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
      createAnnouncement,
    };

    const tree = await renderHub({ repository: repo, roleOverride: 'faculty' });
    await waitFor(() => expect(tree.getByTestId('section-create-chip')).toBeTruthy());

    // Notifications failure keeps unread count intact
    await fireEvent.press(tree.getByTestId('section-notifications-chip'));
    await fireEvent.press(tree.getByTestId('notifications-mark-all-read-btn'));
    await waitFor(() => expect(tree.getByTestId('notifications-error-banner')).toBeTruthy());
    expect(tree.queryByTestId('notifications-success-banner')).toBeNull();
    expect(tree.getByText('2 UNREAD')).toBeTruthy();

    // Faculty create form validation + backend failure + confirmed publish
    await fireEvent.press(tree.getByTestId('section-create-chip'));
    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));
    expect(tree.getByText('Enter an announcement title.')).toBeTruthy();
    expect(tree.getByText('Enter announcement details.')).toBeTruthy();

    await fireEvent.changeText(
      tree.getByTestId('create-announcement-title-input'),
      'Midterm Briefing'
    );
    await fireEvent.changeText(
      tree.getByTestId('create-announcement-body-input'),
      'Hall seating posted tomorrow.'
    );
    await fireEvent.press(tree.getByTestId('create-announcement-audience-select'));
    await fireEvent.press(tree.getByText('Department'));
    await fireEvent.press(tree.getByTestId('create-announcement-priority-select'));
    await fireEvent.press(tree.getByText('Important'));
    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));

    await waitFor(() => expect(tree.getByTestId('create-announcement-error')).toBeTruthy());
    expect(tree.queryByTestId('create-announcement-success')).toBeNull();
    expect(tree.getByTestId('create-announcement-title-input').props.value).toBe(
      'Midterm Briefing'
    );

    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));
    await waitFor(() => expect(tree.getByTestId('create-announcement-success')).toBeTruthy());
    expect(createAnnouncement).toHaveBeenLastCalledWith({
      title: 'Midterm Briefing',
      body: 'Hall seating posted tomorrow.',
      audience: 'department',
      priority: 'important',
      category: 'academic',
    });
  });
});
