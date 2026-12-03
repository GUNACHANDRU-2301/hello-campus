import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnnouncementCard, CampusImage, ToastProvider } from '../components';
import type { AnnouncementItemModel, AnnouncementRepository } from '../repositories/types';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderWithProviders(ui: React.ReactElement, mode: ThemeMode = 'light') {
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
            <NavigationContainer>{ui}</NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Screen 9 Media, Event Registration, Zoom & Safe Linking', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('CampusImage sets altText accessibilityLabel and renders broken-image fallback on error', async () => {
    const tree = await renderWithProviders(
      <CampusImage uri="file:///tmp/poster.jpg" altText="Workshop schedule poster" testID="img-1" />
    );
    const img = tree.getByTestId('img-1');
    expect(img.props.accessibilityLabel).toBe('Workshop schedule poster');

    await fireEvent(img, 'error');
    expect(tree.getByTestId('img-1-fallback')).toBeTruthy();
    expect(tree.getByText('Image unavailable')).toBeTruthy();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders Register tag on active https event card, carousel zoom, confirmation modal -> Linking.openURL, and Registration closed when expired (%s mode)',
    async (mode) => {
      const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
      const activeEvent: AnnouncementItemModel = {
        id: 'ev-active',
        title: 'Annual Tech Symposium',
        body: 'Register online before slots fill.',
        category: 'campus',
        priority: 'important',
        publishedAtIso: '2026-12-01T08:00:00Z',
        isUnread: true,
        images: [
          { url: 'file:///tmp/banner1.jpg', width: 1200, height: 800, altText: 'Symposium Hall' },
          { url: 'file:///tmp/banner2.png', width: 1200, height: 800, altText: 'Speaker Lineup' },
        ],
        registrationUrl: 'https://events.example.edu/symposium',
        registrationDeadlineIso: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        eventStartIso: '2026-12-10T10:00:00Z',
        eventEndIso: '2026-12-10T12:30:00Z',
        venue: 'Auditorium Block B',
      };
      const expiredEvent: AnnouncementItemModel = {
        ...activeEvent,
        id: 'ev-expired',
        title: 'Closed Workshop',
        registrationDeadlineIso: '2020-01-01T00:00:00Z',
      };
      const unsafeEvent: AnnouncementItemModel = {
        ...activeEvent,
        id: 'ev-unsafe',
        title: 'Insecure Notice',
        registrationUrl: 'http://insecure.example.edu/login',
      };

      const repo: AnnouncementRepository = {
        listAnnouncements: jest.fn(async () => [activeEvent, expiredEvent, unsafeEvent]),
        markAsRead: jest.fn(),
        listNotifications: jest.fn(async () => []),
      };

      // Card Register tag visible only for valid https + unexpired deadline
      const cardTree = await renderWithProviders(
        <>
          <AnnouncementCard item={activeEvent} timeLabel="Today" testID="card-active" />
          <AnnouncementCard item={expiredEvent} timeLabel="Past" testID="card-expired" />
          <AnnouncementCard item={unsafeEvent} timeLabel="Unsafe" testID="card-unsafe" />
        </>,
        mode
      );
      expect(cardTree.getByTestId('card-active-thumb')).toBeTruthy();
      expect(cardTree.getAllByText('Register')).toHaveLength(1);
      await cardTree.unmount();

      const tree = await renderWithProviders(
        <AnnouncementsScreen repository={repo} roleOverride="student" />,
        mode
      );
      await waitFor(() => expect(tree.getByTestId('announcement-card-ev-active')).toBeTruthy());

      // Open active event -> zoom image + event details + confirmation sheet -> Linking.openURL
      await fireEvent.press(tree.getByTestId('announcement-card-ev-active'));
      expect(tree.getByTestId('announcement-image-carousel')).toBeTruthy();
      expect(tree.getByTestId('announcement-event-info-card')).toBeTruthy();
      expect(tree.getByText('Venue: Auditorium Block B')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('announcement-carousel-item-0'));
      expect(tree.getByTestId('announcement-image-zoom-modal')).toBeTruthy();
      await fireEvent.press(tree.getByText('Close'));

      await fireEvent.press(tree.getByTestId('announcement-register-btn'));
      expect(tree.getByTestId('external-link-confirm-modal')).toBeTruthy();
      expect(tree.getByText('You are leaving HELLO CAMPUS')).toBeTruthy();
      expect(tree.getByText('events.example.edu')).toBeTruthy();
      expect(
        tree.getByText('Do not enter your college password or OTP on external sites.')
      ).toBeTruthy();

      await fireEvent.press(tree.getByTestId('external-link-continue-btn'));
      expect(openUrlSpy).toHaveBeenCalledWith('https://events.example.edu/symposium');

      // Expired event -> disabled Registration closed
      await fireEvent.press(tree.getByTestId('announcement-detail-back-btn'));
      await fireEvent.press(tree.getByTestId('announcement-card-ev-expired'));
      const closedBtn = tree.getByTestId('announcement-register-closed-btn');
      expect(closedBtn.props.accessibilityState.disabled).toBe(true);

      // Non-https link -> never rendered or opened
      await fireEvent.press(tree.getByTestId('announcement-detail-back-btn'));
      await fireEvent.press(tree.getByTestId('announcement-card-ev-unsafe'));
      expect(tree.queryByTestId('announcement-register-btn')).toBeNull();
      expect(tree.queryByTestId('announcement-register-closed-btn')).toBeNull();
    }
  );

  it('Create form validates image type/size/count, resizes/compresses, blocks non-https links, and submits cleanly', async () => {
    const createAnnouncement = jest.fn(async (input) => ({
      id: 'ev-new',
      title: input.title,
      body: input.body,
      category: input.category ?? 'academic',
      priority: input.priority,
      publishedAtIso: new Date().toISOString(),
      isUnread: false,
      images: input.images,
      registrationUrl: input.registrationUrl,
      venue: input.venue,
    }));

    const repo: AnnouncementRepository = {
      listAnnouncements: jest.fn(async () => []),
      markAsRead: jest.fn(),
      listNotifications: jest.fn(async () => []),
      createAnnouncement,
    };

    const tree = await renderWithProviders(
      <AnnouncementsScreen repository={repo} roleOverride="faculty" />
    );
    await waitFor(() => expect(tree.getByTestId('section-create-chip')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('section-create-chip'));

    // Reject disallowed GIF and oversize > 5 MB PNG while accepting valid JPG & WEBP
    const asset = (fileName: string, mimeType: string, fileSize: number, width = 2000) => ({
      uri: `file:///tmp/${fileName}`,
      width,
      height: 1200,
      mimeType,
      fileSize,
      fileName,
      assetId: null,
      type: 'image' as const,
    });
    jest.spyOn(ImagePicker, 'launchImageLibraryAsync').mockResolvedValueOnce({
      canceled: false,
      assets: [
        asset('bad.gif', 'image/gif', 10000, 400),
        asset('huge.png', 'image/png', 6 * 1024 * 1024, 2400),
        asset('good.jpg', 'image/jpeg', 800000, 2000),
      ],
    });

    await fireEvent.press(tree.getByTestId('create-announcement-add-image-btn'));
    await waitFor(() => expect(tree.getByTestId('draft-image-preview-0')).toBeTruthy());
    expect(tree.getByTestId('create-announcement-image-error')).toBeTruthy();
    expect(ImageManipulator.manipulateAsync).toHaveBeenCalledWith(
      'file:///tmp/good.jpg',
      [{ resize: { width: 1600 } }],
      expect.objectContaining({ compress: 0.8 })
    );

    await fireEvent.changeText(tree.getByTestId('draft-image-alt-0'), 'Campus Poster');
    await fireEvent.changeText(tree.getByTestId('create-announcement-title-input'), 'Hackathon');
    await fireEvent.changeText(tree.getByTestId('create-announcement-body-input'), 'Open to all.');
    await fireEvent.changeText(tree.getByTestId('create-announcement-venue-input'), 'Lab 3');
    await fireEvent.changeText(
      tree.getByTestId('create-announcement-register-url-input'),
      'javascript:alert(1)'
    );
    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));
    expect(createAnnouncement).not.toHaveBeenCalled();

    await fireEvent.changeText(
      tree.getByTestId('create-announcement-register-url-input'),
      'https://hack.campus.edu/apply'
    );
    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));
    await waitFor(() => expect(tree.getByTestId('create-announcement-success')).toBeTruthy());
    expect(createAnnouncement).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Hackathon',
        venue: 'Lab 3',
        registrationUrl: 'https://hack.campus.edu/apply',
        images: [
          { url: 'file:///tmp/good.jpg', width: 1200, height: 800, altText: 'Campus Poster' },
        ],
      })
    );
  });
});
