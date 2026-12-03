import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type {
  AssignmentCommentItem,
  AssignmentItem,
  AssignmentRepository,
} from '../repositories/types';
import { StudentAssignmentsScreen } from '../screens/student/StudentAssignmentsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

const asg = (
  id: string,
  courseCode: string,
  courseTitle: string,
  title: string,
  description: string,
  dueAtIso: string,
  status: AssignmentItem['status']
): AssignmentItem => ({ id, courseCode, courseTitle, title, description, dueAtIso, status });

function makeAssignments(): readonly AssignmentItem[] {
  const future = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  return [
    asg(
      'a-pending',
      'SUB101',
      'Subject A',
      'Pending Task',
      'Upload PDF solution.',
      future,
      'pending'
    ),
    asg(
      'a-submitted',
      'SUB102',
      'Subject B',
      'Submitted Task',
      'Lab report uploaded.',
      future,
      'submitted'
    ),
    asg('a-overdue', 'SUB103', 'Subject C', 'Overdue Task', 'Late worksheet.', past, 'overdue'),
  ];
}

function renderStudentAssignments(
  props: { repository?: AssignmentRepository; isOffline?: boolean } = {},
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
              <StudentAssignmentsScreen {...props} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 7: StudentAssignmentsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows skeleton while loading, then error + retry when backend fails, and never fakes data', async () => {
    let rejectList!: (err: Error) => void;
    const listAssignments = jest.fn(
      () =>
        new Promise<readonly AssignmentItem[]>((_, reject) => {
          rejectList = reject;
        })
    );
    const tree = await renderStudentAssignments({ repository: { listAssignments } });
    expect(tree.getByTestId('student-assignments-skeleton')).toBeTruthy();

    await act(async () => {
      rejectList(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('student-assignments-error')).toBeTruthy();
    });
    await fireEvent.press(tree.getByText('Try again'));
    expect(listAssignments).toHaveBeenCalledTimes(2);

    const defaultTree = await renderStudentAssignments();
    await waitFor(() => {
      expect(defaultTree.getByTestId('student-assignments-error')).toBeTruthy();
    });
    expect(defaultTree.queryByTestId('student-assignments-list')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'supports filtering, detail view, FilePicker submit, comments, refresh, and offline banner in %s mode',
    async (mode) => {
      const listAssignments = jest.fn(async () => makeAssignments());
      const submitAssignment = jest.fn(async (id, attachment) => ({
        ...makeAssignments()[0]!,
        id,
        status: 'submitted' as const,
        submittedAttachment: attachment,
      }));
      const listComments = jest.fn(async (): Promise<readonly AssignmentCommentItem[]> => [
        {
          id: 'cm-1',
          assignmentId: 'a-pending',
          authorName: 'Faculty 1',
          authorRole: 'faculty',
          body: 'Clarification note.',
          visibility: 'classWide',
          createdAtIso: '2026-12-01T10:00:00Z',
        },
      ]);
      const postComment = jest.fn(async (assignmentId, input) => ({
        id: 'cm-2',
        assignmentId,
        authorName: 'Student 1',
        authorRole: 'student' as const,
        body: input.body,
        visibility: input.visibility,
        createdAtIso: '2026-12-01T11:00:00Z',
      }));

      const repo: AssignmentRepository = {
        listAssignments,
        submitAssignment,
        listComments,
        postComment,
      };
      const tree = await renderStudentAssignments({ repository: repo, isOffline: true }, mode);

      await waitFor(() => {
        expect(tree.getByTestId('student-assignments-list')).toBeTruthy();
      });
      expect(tree.getByTestId('student-assignments-offline')).toBeTruthy();

      await fireEvent.press(
        within(tree.getByTestId('student-assignments-filter')).getByText('Overdue')
      );
      expect(tree.getByTestId('assignment-card-a-overdue')).toBeTruthy();
      expect(tree.queryByTestId('assignment-card-a-pending')).toBeNull();

      await fireEvent.press(
        within(tree.getByTestId('student-assignments-filter')).getByText('Pending')
      );
      await fireEvent.press(tree.getByTestId('assignment-card-a-pending'));

      await waitFor(() => {
        expect(tree.getByTestId('student-assignment-detail')).toBeTruthy();
      });
      expect(tree.getByTestId('assignment-due-countdown')).toBeTruthy();
      expect(tree.getByText('Clarification note.')).toBeTruthy();

      // Canceled document picker leaves no attachment (never invents a stub file)
      jest
        .spyOn(DocumentPicker, 'getDocumentAsync')
        .mockResolvedValueOnce({ canceled: true, assets: null });
      await fireEvent.press(tree.getByTestId('student-assignment-file-picker'));
      expect(tree.getByText('Tap to attach PDF, DOC, or archive')).toBeTruthy();

      jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            name: 'Lab4_Submission.pdf',
            size: 1258291,
            uri: 'file:///tmp/Lab4_Submission.pdf',
            mimeType: 'application/pdf',
            lastModified: 1,
          },
        ],
      });
      await fireEvent.press(tree.getByTestId('student-assignment-file-picker'));
      await waitFor(() => expect(tree.getByText('Lab4_Submission.pdf')).toBeTruthy());

      await fireEvent.press(tree.getByTestId('submit-assignment-btn'));
      await waitFor(() => expect(tree.getByTestId('assignment-submit-success')).toBeTruthy());
      expect(submitAssignment).toHaveBeenCalledWith('a-pending', {
        name: 'Lab4_Submission.pdf',
        sizeLabel: '1.2 MB',
        uri: 'file:///tmp/Lab4_Submission.pdf',
        mimeType: 'application/pdf',
      });

      await fireEvent.changeText(
        tree.getByTestId('assignment-comment-input'),
        'Question from student'
      );
      await fireEvent.press(tree.getByTestId('post-comment-btn'));
      await waitFor(() => expect(tree.getByText('Question from student')).toBeTruthy());

      const scroll = tree.getByTestId('student-assignments-scroll');
      await act(async () => scroll.props.refreshControl.props.onRefresh());
      await waitFor(() => {
        expect(listAssignments).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );
});
