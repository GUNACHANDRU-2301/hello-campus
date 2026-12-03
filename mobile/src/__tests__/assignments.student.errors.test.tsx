import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { AssignmentItem, AssignmentRepository } from '../repositories/types';
import { StudentAssignmentsScreen } from '../screens/student/StudentAssignmentsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderStudentAssignments(repository?: AssignmentRepository) {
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
            <NavigationContainer>
              <StudentAssignmentsScreen repository={repository} />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 7: StudentAssignmentsScreen Error & Empty States', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it('shows Server not connected error on submit/comment failure and preserves draft entries', async () => {
    const sampleItem: AssignmentItem = {
      id: 'a-pending',
      courseCode: 'SUB101',
      courseTitle: 'Subject A',
      title: 'Pending Task',
      description: 'Upload PDF solution.',
      dueAtIso: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
      status: 'pending',
    };
    const repo: AssignmentRepository = {
      listAssignments: jest.fn(async () => [sampleItem]),
      submitAssignment: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
      listComments: jest.fn(async () => []),
      postComment: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
    };

    const tree = await renderStudentAssignments(repo);
    await waitFor(() => expect(tree.getByTestId('assignment-card-a-pending')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('assignment-card-a-pending'));
    jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          name: 'Draft_Work.pdf',
          size: 512000,
          uri: 'file:///tmp/Draft_Work.pdf',
          lastModified: 1,
        },
      ],
    });
    await fireEvent.press(tree.getByTestId('student-assignment-file-picker'));
    await waitFor(() => expect(tree.getByText('Draft_Work.pdf')).toBeTruthy());
    await fireEvent.press(tree.getByTestId('submit-assignment-btn'));

    await waitFor(() => expect(tree.getByTestId('assignment-submit-error')).toBeTruthy());
    expect(tree.queryByTestId('assignment-submit-success')).toBeNull();
    expect(tree.getByText('Draft_Work.pdf')).toBeTruthy();

    await fireEvent.changeText(tree.getByTestId('assignment-comment-input'), 'Unsent draft');
    await fireEvent.press(tree.getByTestId('post-comment-btn'));
    await waitFor(() => expect(tree.getByTestId('comment-post-error')).toBeTruthy());
    expect(tree.queryByTestId('comment-post-success')).toBeNull();
    expect(tree.getByTestId('assignment-comment-input').props.value).toBe('Unsent draft');
  });

  it('renders EmptyState when student has zero assignments', async () => {
    const tree = await renderStudentAssignments({ listAssignments: jest.fn(async () => []) });
    await waitFor(() => {
      expect(tree.getByTestId('student-assignments-empty')).toBeTruthy();
    });
  });
});
