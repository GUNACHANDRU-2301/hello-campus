import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { BackendNotConnectedError } from '../../repositories/authRepository';
import { defaultAssignmentRepository } from '../../repositories/campusRepositories';
import type {
  AssignmentCommentItem,
  AssignmentCommentVisibility,
  AssignmentRepository,
} from '../../repositories/types';

export interface UseAssignmentCommentsOptions {
  readonly scopeKey: 'student' | 'faculty';
  readonly assignmentId: string;
  readonly isSampleActive: boolean;
  readonly repository?: AssignmentRepository;
}

/** Shared comment-thread query + mutation hook reused across Student and Faculty views. */
export function useAssignmentComments({
  scopeKey,
  assignmentId,
  isSampleActive,
  repository = defaultAssignmentRepository,
}: UseAssignmentCommentsOptions) {
  const queryClient = useQueryClient();
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentSuccess, setCommentSuccess] = useState<string | null>(null);
  const isPostingRef = useRef(false);

  const queryKey = [
    'assignments',
    `${scopeKey}-comments`,
    assignmentId,
    isSampleActive ? 'dev-sample' : 'live',
  ] as const;

  const commentsQuery = useQuery<readonly AssignmentCommentItem[]>({
    queryKey,
    enabled: Boolean(assignmentId),
    queryFn: async () => {
      if (!assignmentId) return [];
      if (__DEV__ && isSampleActive) {
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevStudentAssignmentsSample();
        if (sample) return sample.commentsByAssignment[assignmentId] ?? [];
      }
      return repository.listComments ? repository.listComments(assignmentId) : [];
    },
  });

  const mutation = useMutation({
    mutationFn: async (input: {
      readonly body: string;
      readonly visibility?: AssignmentCommentVisibility;
    }) => {
      if (!repository.postComment || !assignmentId) {
        throw new BackendNotConnectedError();
      }
      return repository.postComment(assignmentId, input);
    },
    onSuccess: (created) => {
      isPostingRef.current = false;
      queryClient.setQueryData<readonly AssignmentCommentItem[]>(queryKey, (prev) => [
        ...(prev ?? []),
        created,
      ]);
      setCommentError(null);
      setCommentSuccess('Comment added.');
    },
    onError: (err) => {
      isPostingRef.current = false;
      setCommentError(
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not post comment.'
      );
      setCommentSuccess(null);
    },
  });

  const postComment = async (input: {
    readonly body: string;
    readonly visibility?: AssignmentCommentVisibility;
  }): Promise<boolean> => {
    if (!assignmentId || isPostingRef.current || mutation.isPending) {
      return false;
    }
    isPostingRef.current = true;
    setCommentError(null);
    setCommentSuccess(null);
    try {
      await mutation.mutateAsync(input);
      return true;
    } catch {
      return false;
    }
  };

  const resetCommentFeedback = () => {
    setCommentError(null);
    setCommentSuccess(null);
  };

  return {
    comments: commentsQuery.data ?? [],
    isCommentsLoading: commentsQuery.isLoading,
    postComment,
    isPostingComment: mutation.isPending,
    commentError,
    commentSuccess,
    resetCommentFeedback,
  };
}
