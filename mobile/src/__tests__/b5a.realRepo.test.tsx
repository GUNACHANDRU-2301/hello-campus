import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import * as tokenStorage from '../api/tokenStorage';
import { CampusImage, ToastProvider } from '../components';
import { MAX_ANNOUNCEMENT_IMAGES } from '../features/shared/imagePicker';
import { defaultAnnouncementRepository } from '../repositories/campusRepositories';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

async function renderWithProviders(ui: React.ReactElement) {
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

describe('Mobile B5a live AnnouncementRepository, Media Upload, Edit & Soft-Delete', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(tokenStorage, 'getAccessToken').mockResolvedValue('tok-live');
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.50:4000';
    useUiStore.setState({ devSampleDataEnabled: false, isServerWakingUp: false });
    useSessionStore.setState({
      session: {
        accessToken: 'tok-live',
        user: {
          id: 'fac-1',
          fullName: 'Prof. Sharma',
          email: 'fac@campus.edu',
          role: 'faculty',
          department: 'CS',
        },
      },
      isDevPreview: false,
    });
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
    globalThis.fetch = originalFetch;
  });

  it('sends server filter query params, resolves private file URLs, and attaches Bearer headers on backend images', async () => {
    expect(MAX_ANNOUNCEMENT_IMAGES).toBe(3);
    globalThis.fetch = jest.fn(async (input: string) => {
      if (input.includes('/api/v1/announcements?')) {
        return jsonResponse(200, {
          announcements: [
            {
              id: 'ann-1',
              title: 'Mid-Sem Rules',
              body: 'Bring ID card.',
              category: 'exam',
              priority: 'important',
              audience: 'all',
              publishedAtIso: '2026-12-03T10:00:00Z',
              isUnread: true,
              isPinned: true,
              images: [
                {
                  url: '/api/v1/files/f-123/download',
                  width: 800,
                  height: 600,
                  altText: 'Exam map',
                },
              ],
            },
          ],
        });
      }
      return jsonResponse(404, {});
    }) as typeof fetch;

    const items = await defaultAnnouncementRepository.listAnnouncements({
      category: 'exam',
      unreadOnly: true,
      pinnedOnly: true,
      search: 'mid',
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://192.168.1.50:4000/api/v1/announcements?category=exam&unreadOnly=true&pinnedOnly=true&search=mid',
      expect.anything()
    );
    expect(items[0]!.images?.[0]?.url).toBe('http://192.168.1.50:4000/api/v1/files/f-123/download');

    const imgTree = await renderWithProviders(
      <CampusImage uri="/api/v1/files/f-123/download" altText="Exam map" testID="auth-img" />
    );
    expect(imgTree.getByTestId('auth-img').props.source).toEqual({
      uri: 'http://192.168.1.50:4000/api/v1/files/f-123/download',
      headers: { Authorization: 'Bearer tok-live' },
    });
  });

  it('keeps faculty create drafts on failure, sends multipart FormData on success, and supports edit/soft-delete', async () => {
    let failCreate = true;
    let failPatch = true;
    let failDelete = true;
    let currentItem = {
      id: 'ann-10',
      title: 'Initial Notice',
      body: 'Original message',
      category: 'academic',
      priority: 'normal',
      audience: 'class',
      targetClassId: 'cls-a1',
      publishedAtIso: '2026-12-03T09:00:00Z',
      editedAtIso: null as string | null,
      isEdited: false,
      isUnread: true,
      authorUserId: 'fac-1',
      authorName: 'Prof. Sharma',
      images: [],
    };

    jest.spyOn(ImagePicker, 'launchImageLibraryAsync').mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: 'file:///tmp/notice.png',
          width: 1000,
          height: 800,
          mimeType: 'image/png',
          fileSize: 20480,
          fileName: 'notice.png',
          assetId: null,
          type: 'image',
        },
      ],
    });

    globalThis.fetch = jest.fn(async (input: string, init?: RequestInit) => {
      if (input.endsWith('/api/v1/timetables/me')) {
        return jsonResponse(200, {
          mode: 'faculty',
          facultySlots: [
            {
              classId: 'cls-a1',
              classCode: 'CSE-A',
              className: 'CSE Section A',
              departmentCode: 'CS',
              slotType: 'THEORY',
            },
          ],
        });
      }
      if (input.endsWith('/api/v1/announcements') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, { announcements: [currentItem] });
      }
      if (input.includes('/api/v1/notifications')) {
        return jsonResponse(200, { notifications: [], unreadCount: 0, nextCursor: null });
      }
      if (
        input.endsWith('/api/v1/announcements/ann-10') &&
        (!init?.method || init.method === 'GET')
      ) {
        return jsonResponse(200, { announcement: currentItem });
      }
      if (input.endsWith('/api/v1/announcements') && init?.method === 'POST') {
        expect(init.body instanceof FormData).toBe(true);
        if (failCreate) {
          return jsonResponse(500, { error: { code: 'INTERNAL_ERROR', message: 'Upload failed' } });
        }
        return jsonResponse(201, {
          announcement: { ...currentItem, id: 'ann-11', title: 'Lab Viva Notice' },
        });
      }
      if (input.endsWith('/api/v1/announcements/ann-10') && init?.method === 'PATCH') {
        if (failPatch) {
          return jsonResponse(500, {
            error: { code: 'INTERNAL_ERROR', message: 'Edit save failed' },
          });
        }
        currentItem = {
          ...currentItem,
          title: 'Revised Notice',
          editedAtIso: '2026-12-03T11:00:00Z',
          isEdited: true,
        };
        return jsonResponse(200, { announcement: currentItem });
      }
      if (input.endsWith('/api/v1/announcements/ann-10') && init?.method === 'DELETE') {
        if (failDelete) {
          return jsonResponse(403, { error: { code: 'FORBIDDEN', message: 'Cannot delete' } });
        }
        return { ok: true, status: 204 } as unknown as Response;
      }
      return jsonResponse(404, {});
    }) as typeof fetch;

    const tree = await renderWithProviders(<AnnouncementsScreen />);
    await waitFor(() => expect(tree.getByTestId('announcement-card-ann-10')).toBeTruthy());

    // Faculty create: failure preserves title, body, link & image; retry succeeds
    await fireEvent.press(tree.getByTestId('section-create-chip'));
    await waitFor(() => expect(tree.getByTestId('create-announcement-class-select')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('create-announcement-add-image-btn'));
    await waitFor(() => expect(tree.getByTestId('draft-image-preview-0')).toBeTruthy());
    await fireEvent.changeText(
      tree.getByTestId('create-announcement-title-input'),
      'Lab Viva Notice'
    );
    await fireEvent.changeText(
      tree.getByTestId('create-announcement-body-input'),
      'Bring lab manual.'
    );
    await fireEvent.changeText(
      tree.getByTestId('create-announcement-register-url-input'),
      'https://campus.edu/viva'
    );

    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));
    await waitFor(() => expect(tree.getByTestId('create-announcement-error')).toBeTruthy());
    expect(tree.queryByTestId('create-announcement-success')).toBeNull();
    expect(tree.getByTestId('create-announcement-title-input').props.value).toBe('Lab Viva Notice');
    expect(tree.getByTestId('draft-image-preview-0')).toBeTruthy();

    failCreate = false;
    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));
    await waitFor(() => expect(tree.getByTestId('create-announcement-success')).toBeTruthy());

    // Open ann-10 -> edit fails preserving draft -> retry succeeds showing Edited tag -> delete fails then succeeds
    await fireEvent.press(tree.getByTestId('section-announcements-chip'));
    await waitFor(() => expect(tree.getByTestId('announcement-card-ann-10')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('announcement-card-ann-10'));
    await waitFor(() => expect(tree.getByTestId('announcement-edit-btn')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('announcement-edit-btn'));
    await fireEvent.changeText(tree.getByTestId('edit-announcement-title-input'), 'Revised Notice');

    await fireEvent.press(tree.getByTestId('announcement-save-edit-btn'));
    await waitFor(() => expect(tree.getByTestId('edit-announcement-error')).toBeTruthy());
    expect(tree.getByTestId('edit-announcement-title-input').props.value).toBe('Revised Notice');

    failPatch = false;
    await fireEvent.press(tree.getByTestId('announcement-save-edit-btn'));
    await waitFor(() => expect(tree.getByTestId('announcement-edited-tag')).toBeTruthy());

    await fireEvent.press(tree.getByTestId('announcement-delete-btn'));
    await fireEvent.press(tree.getByTestId('announcement-delete-confirm-btn'));
    await waitFor(() => expect(tree.getByTestId('announcement-delete-error')).toBeTruthy());

    failDelete = false;
    await fireEvent.press(tree.getByTestId('announcement-delete-confirm-btn'));
    await waitFor(() => expect(tree.queryByTestId('announcement-card-ann-10')).toBeNull());
  });
});
