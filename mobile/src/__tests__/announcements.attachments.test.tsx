import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import * as tokenStorage from '../api/tokenStorage';
import { ToastProvider } from '../components';
import { realAnnouncementRepository } from '../repositories/announcementApiRepository';
import type { AnnouncementItemModel, AnnouncementRepository } from '../repositories/types';
import { AnnouncementsScreen } from '../screens/shared/AnnouncementsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderWithProviders(ui: React.ReactElement) {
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

describe('Mobile Announcements File Attachments & Faculty Upload', () => {
  const prevApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.campus.test';
    jest.spyOn(tokenStorage, 'getAccessToken').mockResolvedValue('tok-ann');
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = prevApiUrl;
    globalThis.fetch = originalFetch;
  });

  it('displays announcement carousel and attachments in detail view and downloads via authenticated transfer', async () => {
    const dlSpy = jest
      .spyOn(File, 'downloadFileAsync')
      .mockResolvedValueOnce({ uri: 'file:///cache/syllabus.pdf' } as File);

    const ann: AnnouncementItemModel = {
      id: 'ann-att-1',
      title: 'Exam Timetable & Poster',
      body: 'Open attached PDF schedule.',
      category: 'exam',
      priority: 'important',
      publishedAtIso: '2026-12-13T09:00:00Z',
      isUnread: true,
      images: [{ url: 'https://api.campus.test/api/v1/files/img-1/download', width: 800, height: 600 }],
      attachments: [
        {
          id: 'att-1',
          fileId: 'f-1',
          downloadUrl: '/api/v1/files/f-1/download',
          mimeType: 'application/pdf',
          fileName: 'syllabus.pdf',
          sizeBytes: 51200,
          sizeLabel: '50 KB',
        },
      ],
    };

    const repo: AnnouncementRepository = {
      listAnnouncements: jest.fn(async () => [ann]),
      markAsRead: jest.fn(async () => undefined),
      listNotifications: jest.fn(async () => []),
    };

    const tree = await renderWithProviders(
      <AnnouncementsScreen repository={repo} roleOverride="student" />
    );

    await waitFor(() => expect(tree.getByText('1 file')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('announcement-card-ann-att-1'));

    await waitFor(() => expect(tree.getByTestId('announcement-image-carousel')).toBeTruthy());
    expect(tree.getByTestId('announcement-attachments-section')).toBeTruthy();
    expect(tree.getByText('syllabus.pdf')).toBeTruthy();
    expect(tree.getByText('50 KB')).toBeTruthy();

    await fireEvent.press(tree.getByTestId('announcement-attachment-item-0'));
    await waitFor(() => expect(dlSpy).toHaveBeenCalledTimes(1));
    expect(dlSpy.mock.calls[0]![0]).toBe('https://api.campus.test/api/v1/files/f-1/download');
    expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/syllabus.pdf', {
      dialogTitle: 'syllabus.pdf',
    });
  });

  it('lets faculty attach documents in create form and uploads FormData via realAnnouncementRepository', async () => {
    jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          name: 'lab-manual.pdf',
          size: 4096,
          uri: 'file:///tmp/lab-manual.pdf',
          mimeType: 'application/pdf',
          lastModified: 1,
        },
      ],
    });

    const createAnnouncementSpy = jest.fn(async () => ({
      id: 'ann-new-1',
      title: 'Lab Manual',
      body: 'Read before Tuesday lab.',
      category: 'academic' as const,
      priority: 'normal' as const,
      publishedAtIso: '2026-12-13T10:00:00Z',
      isUnread: false,
    }));

    const repo: AnnouncementRepository = {
      listAnnouncements: jest.fn(async () => []),
      markAsRead: jest.fn(async () => undefined),
      listNotifications: jest.fn(async () => []),
      listClassOptions: jest.fn(async () => [{ label: 'CS-A', value: 'cls-1' }]),
      createAnnouncement: createAnnouncementSpy,
    };

    const tree = await renderWithProviders(
      <AnnouncementsScreen repository={repo} roleOverride="faculty" />
    );
    await waitFor(() => expect(tree.getByTestId('section-create-chip')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('section-create-chip'));

    await fireEvent.changeText(tree.getByTestId('create-announcement-title-input'), 'Lab Manual');
    await fireEvent.changeText(
      tree.getByTestId('create-announcement-body-input'),
      'Read before Tuesday lab.'
    );
    await fireEvent.press(tree.getByTestId('create-announcement-add-attachment-btn'));

    await waitFor(() => expect(tree.getByTestId('draft-attachment-row-0')).toBeTruthy());
    expect(tree.getByText('lab-manual.pdf')).toBeTruthy();

    await fireEvent.press(tree.getByTestId('publish-announcement-btn'));
    await waitFor(() => expect(createAnnouncementSpy).toHaveBeenCalledTimes(1));
    expect((createAnnouncementSpy.mock.calls[0] as unknown[])[0]).toMatchObject({
      title: 'Lab Manual',
      attachments: [{ name: 'lab-manual.pdf', uri: 'file:///tmp/lab-manual.pdf' }],
    });

    // Real repository sends FormData with attachments field
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 201,
      json: async () => ({ announcement: { id: 'a1', title: 'X', body: 'Y', category: 'academic', priority: 'normal', publishedAtIso: '2026-12-13T10:00:00Z', isUnread: false, attachments: [] } }),
    })) as unknown as typeof fetch;
    globalThis.fetch = fetchMock;

    await realAnnouncementRepository.createAnnouncement!({
      title: 'Real Upload',
      body: 'Multipart check',
      audience: 'class',
      targetClassId: 'cls-1',
      priority: 'normal',
      attachments: [
        { name: 'notes.docx', sizeLabel: '12 KB', uri: 'file:///tmp/notes.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const reqInit = (fetchMock as unknown as jest.Mock).mock.calls[0]![1] as RequestInit;
    expect(reqInit.body).toBeInstanceOf(FormData);
  });
});
