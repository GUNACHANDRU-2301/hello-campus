import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';

import { type PickedFileInfo, useToast } from '../../components';
import { BackendNotConnectedError } from '../../repositories/authRepository';
import { defaultAssignmentRepository } from '../../repositories/campusRepositories';
import type { AssignmentItem, AssignmentRepository } from '../../repositories/types';
import { useUiStore } from '../../store/uiStore';
import { pickDocumentFile } from '../shared/documentPicker';
import { useAssignmentComments } from './useAssignmentComments';

export type AssignmentFilterMode = 'all' | 'pending' | 'submitted' | 'overdue';

export interface UseStudentAssignmentsOptions {
  readonly repository?: AssignmentRepository;
  readonly onPickFile?: () => Promise<PickedFileInfo | null>;
}

/**
 * Coordinates Student Assignments listing, status filters, detail selection,
 * file attachment submission, and assignment comment thread mutations.
 */
export function useStudentAssignments({
  repository = defaultAssignmentRepository,
  onPickFile,
}: UseStudentAssignmentsOptions = {}) {
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<AssignmentFilterMode>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pickedFile, setPickedFile] = useState<PickedFileInfo | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  const listQuery = useQuery<readonly AssignmentItem[]>({
    queryKey: ['assignments', 'student', isSampleActive ? 'dev-sample' : 'live'],
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevStudentAssignmentsSample();
        if (sample) return sample.assignments;
      }
      return repository.listAssignments();
    },
  });

  const assignments = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedId) ?? null,
    [assignments, selectedId]
  );

  const filteredAssignments = useMemo(() => {
    if (filter === 'all') return assignments;
    if (filter === 'submitted') {
      return assignments.filter((a) => a.status === 'submitted' || a.status === 'graded');
    }
    return assignments.filter((a) => a.status === filter);
  }, [assignments, filter]);

  const commentState = useAssignmentComments({
    scopeKey: 'student',
    assignmentId: selectedAssignment?.id ?? '',
    isSampleActive,
    repository,
  });

  const submitMutation = useMutation({
    mutationFn: async (payload: { assignmentId: string; file: PickedFileInfo }) => {
      if (!repository.submitAssignment) {
        throw new BackendNotConnectedError();
      }
      return repository.submitAssignment(payload.assignmentId, payload.file);
    },
    onSuccess: (updated) => {
      isSubmittingRef.current = false;
      queryClient.setQueryData<readonly AssignmentItem[]>(
        ['assignments', 'student', isSampleActive ? 'dev-sample' : 'live'],
        (prev) => (prev ?? []).map((item) => (item.id === updated.id ? updated : item))
      );
      setPickedFile(null);
      setSubmitError(null);
      const msg = 'Assignment submitted cleanly.';
      setSubmitSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isSubmittingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not submit assignment.';
      setSubmitError(msg);
      setSubmitSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const openAssignment = (id: string) => {
    setSelectedId(id);
    setPickedFile(null);
    setSubmitError(null);
    setSubmitSuccess(null);
    commentState.resetCommentFeedback();
  };

  const closeDetail = () => {
    setSelectedId(null);
    setSubmitError(null);
    setSubmitSuccess(null);
    commentState.resetCommentFeedback();
  };

  const handlePickFile = async () => {
    setSubmitError(null);
    const result = onPickFile ? await onPickFile() : await pickDocumentFile();
    if (result) {
      setPickedFile(result);
    }
  };

  const submitAssignment = () => {
    if (!selectedAssignment || isSubmittingRef.current || submitMutation.isPending) return;
    if (!pickedFile) {
      setSubmitError('Attach a file before submitting.');
      return;
    }
    isSubmittingRef.current = true;
    setSubmitError(null);
    setSubmitSuccess(null);
    submitMutation.mutate({ assignmentId: selectedAssignment.id, file: pickedFile });
  };

  const errorMessage =
    listQuery.error instanceof Error && listQuery.error.message
      ? listQuery.error.message
      : 'Unable to reach assignments service.';

  return {
    filter,
    setFilter,
    assignments,
    filteredAssignments,
    selectedAssignment,
    openAssignment,
    closeDetail,
    pickedFile,
    pickFile: handlePickFile,
    clearFile: () => setPickedFile(null),
    submitAssignment,
    isSubmitting: submitMutation.isPending,
    submitError,
    submitSuccess,
    ...commentState,
    isSampleActive,
    isLoading: listQuery.isLoading,
    isRefetching: listQuery.isRefetching && !listQuery.isLoading,
    isError: listQuery.isError,
    errorMessage,
    isEmpty: Boolean(listQuery.data && listQuery.data.length === 0),
    refetch: listQuery.refetch,
  };
}
