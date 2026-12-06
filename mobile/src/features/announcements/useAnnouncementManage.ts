import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { useToast } from '../../components';
import { BackendNotConnectedError } from '../../repositories/authRepository';
import type {
  AnnouncementItemModel,
  AnnouncementRepository,
  UpdateAnnouncementInput,
} from '../../repositories/types';
import type { LoadedAnnouncementsCache } from './useAnnouncementCreate';

/** Coordinates server-confirmed announcement editing and soft deletion, keeping drafts on error. */
export function useAnnouncementManage(
  repository: AnnouncementRepository,
  queryKey: readonly unknown[],
  onDeleted: () => void
) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const isSavingRef = useRef(false);
  const isDeletingRef = useRef(false);

  const editMutation = useMutation({
    mutationFn: async (vars: {
      readonly id: string;
      readonly input: UpdateAnnouncementInput;
    }): Promise<AnnouncementItemModel> => {
      if (!repository.updateAnnouncement) throw new BackendNotConnectedError();
      return repository.updateAnnouncement(vars.id, vars.input);
    },
    onSuccess: (updated) => {
      isSavingRef.current = false;
      queryClient.setQueryData<LoadedAnnouncementsCache>(queryKey, (prev) => ({
        announcements: (prev?.announcements ?? []).map((a) => (a.id === updated.id ? updated : a)),
        notifications: prev?.notifications ?? [],
      }));
      queryClient.setQueriesData<AnnouncementItemModel>(
        { queryKey: ['announcement-detail', updated.id] },
        updated
      );
      setEditError(null);
      showToast({ tone: 'success', message: 'Announcement updated.' });
    },
    onError: (err) => {
      isSavingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not save changes.';
      setEditError(msg);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!repository.deleteAnnouncement) throw new BackendNotConnectedError();
      await repository.deleteAnnouncement(id);
      return id;
    },
    onSuccess: (deletedId) => {
      isDeletingRef.current = false;
      queryClient.setQueryData<LoadedAnnouncementsCache>(queryKey, (prev) => ({
        announcements: (prev?.announcements ?? []).filter((a) => a.id !== deletedId),
        notifications: prev?.notifications ?? [],
      }));
      setDeleteError(null);
      showToast({ tone: 'success', message: 'Announcement deleted.' });
      onDeleted();
    },
    onError: (err) => {
      isDeletingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not delete announcement.';
      setDeleteError(msg);
      showToast({ tone: 'danger', message: msg });
    },
  });

  return {
    editAnnouncement: async (id: string, input: UpdateAnnouncementInput): Promise<boolean> => {
      if (isSavingRef.current || editMutation.isPending) return false;
      isSavingRef.current = true;
      setEditError(null);
      try {
        await editMutation.mutateAsync({ id, input });
        return true;
      } catch {
        return false;
      }
    },
    isUpdating: editMutation.isPending,
    editError,
    clearEditError: () => setEditError(null),
    deleteAnnouncement: (id: string) => {
      if (isDeletingRef.current || deleteMutation.isPending) return;
      isDeletingRef.current = true;
      setDeleteError(null);
      deleteMutation.mutate(id);
    },
    isDeleting: deleteMutation.isPending,
    deleteError,
    clearDeleteError: () => setDeleteError(null),
  };
}
