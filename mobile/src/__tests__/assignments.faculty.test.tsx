import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { AssignmentItem, AssignmentRepository } from '../repositories/types';
import { encodeFacultyTeachingTarget } from '../repositories/teachingTarget';
import { FacultyAssignmentsScreen } from '../screens/faculty/FacultyAssignmentsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function makeAssignment(): AssignmentItem {
  return {
    id: 'fa-1',
    courseCode: 'SUB101',
    courseTitle: 'Subject A',
    title: 'Sample Faculty Task',
    description: 'Submit lab solution.',
    dueAtIso: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
    status: 'pending',
  };
}

function renderFacultyAssignments(
  props: { assignmentRepository?: AssignmentRepository; isOffline?: boolean } = {},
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
              <FacultyAssignmentsScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 7: FacultyAssignmentsScreen', () => {
  const teachingTarget = encodeFacultyTeachingTarget({
    classId: '00000000-0000-4000-8000-000000000001',
    subjectTitle: 'Subject A',
  });
  const teachingOption = { label: 'Subject A · A1', value: teachingTarget };

  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows skeleton, then error + retry on unconnected repo, and never fakes publish success', async () => {
    let rejectList!: (err: Error) => void;
    const listAssignments = jest.fn<Promise<readonly AssignmentItem[]>, []>();
    listAssignments.mockImplementationOnce(
      () =>
        new Promise<readonly AssignmentItem[]>((_, reject) => {
          rejectList = reject;
        })
    );
    listAssignments.mockResolvedValueOnce([]);
    const tree = await renderFacultyAssignments({
      assignmentRepository: {
        listAssignments,
        listCourseOptions: jest.fn(async () => [teachingOption]),
      },
    });
    expect(tree.getByTestId('faculty-assignments-skeleton')).toBeTruthy();

    await act(async () => {
      rejectList(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('faculty-assignments-error')).toBeTruthy();
    });
    await fireEvent.press(tree.getByText('Try again'));
    expect(listAssignments).toHaveBeenCalledTimes(2);

    // Switch to Create tab on unconnected backend -> submit surfaces Server not connected
    await fireEvent.press(tree.getByText('Create'));
    await fireEvent.press(tree.getByTestId('faculty-assignment-class-select'));
    await fireEvent.press(tree.getByText(teachingOption.label));
    await fireEvent.changeText(tree.getByTestId('faculty-assignment-title-input'), 'New Task');
    await fireEvent.changeText(
      tree.getByTestId('faculty-assignment-desc-input'),
      'Follow steps 1-3.'
    );
    await fireEvent.press(tree.getByTestId('publish-assignment-btn'));

    await waitFor(() => {
      expect(tree.getByTestId('faculty-create-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('faculty-create-success')).toBeNull();
    expect(tree.getByTestId('faculty-assignment-title-input').props.value).toBe('New Task');
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'renders submissions list shell, validates/publishes create form via repo, offline banner, and refresh in %s mode',
    async (mode) => {
      const listAssignments = jest.fn(async () => [makeAssignment()]);
      const createAssignment = jest.fn(async (input) => ({
        id: 'fa-new',
        courseCode: input.classOrCourseCode,
        courseTitle: 'Subject A',
        title: input.title,
        description: input.description,
        dueAtIso: input.dueAtIso,
        status: 'pending' as const,
        attachment: input.attachment,
      }));

      const repo: AssignmentRepository = {
        listAssignments,
        listSubmissions: jest.fn(async () => [
          {
            submissionId: 'sub-1',
            assignmentId: 'fa-1',
            studentName: 'Student 1',
            rollNumber: 'ROLL001',
            status: 'submitted' as const,
            attachmentName: 'ROLL001.pdf',
            submittedAtIso: '2026-12-01T10:00:00Z',
          },
        ]),
        listComments: jest.fn(async () => []),
        listCourseOptions: jest.fn(async () => [teachingOption]),
        createAssignment,
      };

      const tree = await renderFacultyAssignments(
        { assignmentRepository: repo, isOffline: true },
        mode
      );
      await waitFor(() => {
        expect(tree.getByTestId('faculty-submissions-view')).toBeTruthy();
      });

      expect(tree.getByTestId('faculty-assignments-offline')).toBeTruthy();
      expect(tree.getByTestId('submission-row-sub-1')).toBeTruthy();
      expect(tree.getByText('ROLL001.pdf')).toBeTruthy();

      await fireEvent.press(tree.getByText('Create'));
      await fireEvent.press(tree.getByTestId('publish-assignment-btn'));
      expect(tree.getByText('Enter an assignment title.')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('faculty-assignment-class-select'));
      await fireEvent.press(tree.getByText(teachingOption.label));
      await fireEvent.changeText(tree.getByTestId('faculty-assignment-title-input'), 'Lab Brief 5');
      await fireEvent.changeText(
        tree.getByTestId('faculty-assignment-desc-input'),
        'Upload ZIP + PDF.'
      );
      // Canceled picker leaves no attachment (never invents stub file)
      jest
        .spyOn(DocumentPicker, 'getDocumentAsync')
        .mockResolvedValueOnce({ canceled: true, assets: null });
      await fireEvent.press(tree.getByTestId('faculty-assignment-file-picker'));
      expect(tree.getByText('Attach reference brief or rubric')).toBeTruthy();

      jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            name: 'Lab_Brief_5.pdf',
            size: 655360,
            uri: 'file:///tmp/Lab_Brief_5.pdf',
            mimeType: 'application/pdf',
            lastModified: 1,
          },
        ],
      });
      await fireEvent.press(tree.getByTestId('faculty-assignment-file-picker'));
      await waitFor(() => {
        expect(tree.getByText('Lab_Brief_5.pdf')).toBeTruthy();
      });
      await fireEvent.press(tree.getByTestId('publish-assignment-btn'));

      await waitFor(() => {
        expect(tree.getByTestId('faculty-create-success')).toBeTruthy();
      });
      expect(createAssignment).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Lab Brief 5',
          classId: '00000000-0000-4000-8000-000000000001',
          subjectTitle: 'Subject A',
          attachment: {
            name: 'Lab_Brief_5.pdf',
            sizeLabel: '640 KB',
            uri: 'file:///tmp/Lab_Brief_5.pdf',
            mimeType: 'application/pdf',
          },
        })
      );

      const scroll = tree.getByTestId('faculty-assignments-scroll');
      await act(async () => {
        scroll.props.refreshControl.props.onRefresh();
      });
      await waitFor(() => {
        expect(listAssignments).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );

  it('renders EmptyState on submissions tab when faculty has published zero assignments', async () => {
    const tree = await renderFacultyAssignments({
      assignmentRepository: { listAssignments: jest.fn(async () => []) },
    });
    await waitFor(() => {
      expect(tree.getByTestId('faculty-assignments-empty')).toBeTruthy();
    });
  });

  it('shows a clear empty teaching-target state instead of fallback courses', async () => {
    const tree = await renderFacultyAssignments({
      assignmentRepository: {
        listAssignments: jest.fn(async () => []),
        listCourseOptions: jest.fn(async () => []),
      },
    });
    await fireEvent.press(tree.getByText('Create'));
    expect(tree.getByText('No published teaching subjects are available to assign.')).toBeTruthy();
    expect(tree.queryByText('SUB101 · Class A')).toBeNull();
    expect(tree.queryByText('SUB102 · Class B')).toBeNull();
  });
});
