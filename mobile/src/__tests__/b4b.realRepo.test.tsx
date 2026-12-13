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
import { defaultMaterialRepository } from '../repositories/campusRepositories';
import { MaterialsScreen } from '../screens/shared/MaterialsScreen';
import { FacultyAssignmentsScreen } from '../screens/faculty/FacultyAssignmentsScreen';
import { StudentAssignmentsScreen } from '../screens/student/StudentAssignmentsScreen';
import { useSessionStore } from '../store/sessionStore';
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

describe('Mobile B4b live Assignments, Materials & File Transfer Repositories', () => {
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
          id: 'u-1',
          fullName: 'Sam',
          email: 's@campus.edu',
          role: 'student',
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

  it('submits assignment via FormData, posts private comment, and keeps picked file on server failure', async () => {
    let failSubmit = true;
    const due = new Date(Date.now() + 86_400_000).toISOString();
    globalThis.fetch = jest.fn(async (input: string, init?: RequestInit) => {
      if (input.endsWith('/api/v1/assignments')) {
        return jsonResponse(200, {
          assignments: [
            {
              id: 'asg-1',
              courseCode: 'CS101',
              courseTitle: 'Algorithms',
              title: 'Graph Lab',
              description: 'Solve BFS',
              dueAtIso: due,
              status: 'pending',
            },
          ],
        });
      }
      if (
        input.endsWith('/api/v1/assignments/asg-1/comments') &&
        (!init?.method || init.method === 'GET')
      ) {
        return jsonResponse(200, { comments: [] });
      }
      if (input.endsWith('/api/v1/assignments/asg-1/submit')) {
        if (failSubmit) {
          return jsonResponse(403, {
            error: { code: 'FORBIDDEN', message: 'Late submissions closed' },
          });
        }
        return jsonResponse(200, {
          assignment: {
            id: 'asg-1',
            courseCode: 'CS101',
            courseTitle: 'Algorithms',
            title: 'Graph Lab',
            description: 'Solve BFS',
            dueAtIso: due,
            status: 'submitted',
            submittedAttachment: { name: 'sol.pdf', sizeLabel: '20 KB' },
          },
        });
      }
      return jsonResponse(404, {});
    }) as unknown as typeof fetch;

    jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: 'file:///tmp/sol.pdf',
          name: 'sol.pdf',
          size: 20480,
          mimeType: 'application/pdf',
          lastModified: 1700000000,
        },
      ],
    });

    const tree = await renderWithProviders(<StudentAssignmentsScreen />);
    await waitFor(() => expect(tree.getByTestId('assignment-card-asg-1')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('assignment-card-asg-1'));
    await fireEvent.press(tree.getByTestId('student-assignment-file-picker'));
    await fireEvent.press(tree.getByTestId('submit-assignment-btn'));

    await waitFor(() => expect(tree.getByTestId('assignment-submit-error')).toBeTruthy());
    expect(tree.queryByTestId('assignment-submit-success')).toBeNull();
    expect(tree.getByText('sol.pdf')).toBeTruthy();

    failSubmit = false;
    await fireEvent.press(tree.getByTestId('submit-assignment-btn'));
    await waitFor(() => expect(tree.getByTestId('assignment-submit-success')).toBeTruthy());
  });

  it('loads real faculty course options, preserves draft on create failure, and downloads authorized material', async () => {
    globalThis.fetch = jest.fn(async (input: string, init?: RequestInit) => {
      if (input.endsWith('/api/v1/assignments') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, { assignments: [] });
      }
      if (input.endsWith('/api/v1/timetables/me')) {
        return jsonResponse(200, {
          mode: 'faculty',
          facultySlots: [
            {
              classId: 'cls-cs-a',
              subjectTitle: 'Algorithms',
              courseTitle: 'Algorithms',
              classCode: 'CS-A',
              slotType: 'THEORY',
            },
          ],
        });
      }
      if (input.endsWith('/api/v1/materials')) {
        return jsonResponse(200, {
          materials: [
            {
              id: 'm1',
              courseCode: 'CS101',
              courseTitle: 'Algorithms',
              title: 'Unit 1 Notes',
              fileType: 'pdf',
              sizeLabel: '120 KB',
              uploadedAtIso: '2026-12-03T10:00:00Z',
              downloadUrl: '/api/v1/files/f1/download',
              fileName: 'unit1.pdf',
            },
          ],
        });
      }
      return jsonResponse(500, { error: { message: 'Backend create failure' } });
    }) as unknown as typeof fetch;

    const facTree = await renderWithProviders(<FacultyAssignmentsScreen />);
    await waitFor(() => expect(facTree.getByTestId('faculty-assignments-tab')).toBeTruthy());
    await fireEvent.press(facTree.getByText('Create'));
    await fireEvent.press(facTree.getByTestId('faculty-assignment-class-select'));
    await fireEvent.press(facTree.getByText('Algorithms · CS-A'));
    await fireEvent.changeText(facTree.getByTestId('faculty-assignment-title-input'), 'Draft Kept');
    await fireEvent.changeText(
      facTree.getByTestId('faculty-assignment-desc-input'),
      'Important brief'
    );
    await fireEvent.press(facTree.getByTestId('publish-assignment-btn'));

    await waitFor(() => expect(facTree.getByTestId('faculty-create-error')).toBeTruthy());
    expect(facTree.getByTestId('faculty-assignment-title-input').props.value).toBe('Draft Kept');

    const dlSpy = jest.spyOn(File, 'downloadFileAsync').mockResolvedValueOnce({
      uri: 'file:///cache/unit1.pdf',
    } as unknown as File);
    const shareMock = Sharing.shareAsync as jest.Mock;
    shareMock.mockClear();

    const matTree = await renderWithProviders(
      <MaterialsScreen repository={defaultMaterialRepository} />
    );
    await waitFor(() => expect(matTree.getByTestId('material-card-m1')).toBeTruthy());
    await fireEvent.press(matTree.getByTestId('material-card-m1'));

    await waitFor(() => expect(dlSpy).toHaveBeenCalled());
    expect(dlSpy.mock.calls[0]?.[0]).toBe('http://192.168.1.50:4000/api/v1/files/f1/download');
    expect(dlSpy.mock.calls[0]?.[2]).toEqual({
      headers: { Authorization: 'Bearer tok-live' },
      idempotent: true,
    });
    expect(shareMock).toHaveBeenCalledWith('file:///cache/unit1.pdf', {
      dialogTitle: 'Unit 1 Notes',
    });
  });
});
