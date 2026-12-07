import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';

import { useToast } from '../../components';
import { BackendNotConnectedError } from '../../repositories/authRepository';
import { defaultAnnouncementRepository } from '../../repositories/campusRepositories';
import type {
  AnnouncementItemModel,
  AnnouncementRepository,
  UserRole,
} from '../../repositories/types';
import { useUiStore } from '../../store/uiStore';
import {
  groupNotificationsByDay,
  type NotificationDayGroup,
  sortPinnedRecentFirst,
} from './announcementHelpers';
import { type LoadedAnnouncementsCache, useAnnouncementCreate } from './useAnnouncementCreate';
import { useAnnouncementManage } from './useAnnouncementManage';

export type { NotificationDayGroup };
export type AnnouncementsTabSection = 'announcements' | 'notifications' | 'create';
export type AnnouncementFilterMode =
  'all' | 'unread' | 'pinned' | 'urgent' | 'academic' | 'exam' | 'campus';

/** Coordinates Announcements (pinned-first, filters, search, detail, mark-read, edit/delete) + Create. */
export function useAnnouncementsData(
  repository: AnnouncementRepository = defaultAnnouncementRepository,
  role: UserRole = 'student',
  initialSection: AnnouncementsTabSection = 'announcements'
) {
  const devSampleEnabled = useUiStore((s) => s.devSampleDataEnabled);
  const isSampleActive = __DEV__ && devSampleEnabled;
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [section, setSection] = useState<AnnouncementsTabSection>(initialSection);
  const [filter, setFilter] = useState<AnnouncementFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [markReadError, setMarkReadError] = useState<string | null>(null);
  const [markReadSuccess, setMarkReadSuccess] = useState<string | null>(null);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifSuccess, setNotifSuccess] = useState<string | null>(null);

  const isMarkingRef = useRef(false);
  const isMarkingAllRef = useRef(false);
  const queryKey = useMemo(
    () => ['announcements-hub', isSampleActive ? 'dev-sample' : 'live'] as const,
    [isSampleActive]
  );

  const query = useQuery<LoadedAnnouncementsCache>({
    queryKey,
    queryFn: async () => {
      if (__DEV__ && isSampleActive) {
        const fixtures = require('./devFixtures') as typeof import('./devFixtures');
        const sample = fixtures.getDevAnnouncementsSample();
        if (sample) return sample;
      }
      const [announcements, notifications] = await Promise.all([
        repository.listAnnouncements(),
        repository.listNotifications ? repository.listNotifications() : Promise.resolve([]),
      ]);
      return { announcements, notifications };
    },
  });

  const sortedAnnouncements = useMemo(
    () => sortPinnedRecentFirst(query.data?.announcements ?? []),
    [query.data?.announcements]
  );

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedAnnouncements.filter((item) => {
      if (filter === 'unread' && !item.isUnread) return false;
      if (filter === 'pinned' && !item.isPinned) return false;
      if (filter === 'urgent' && item.priority !== 'urgent' && item.category !== 'urgent')
        return false;
      if (
        (filter === 'academic' || filter === 'exam' || filter === 'campus') &&
        item.category !== filter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [filter, searchQuery, sortedAnnouncements]);

  const detailQuery = useQuery({
    queryKey: ['announcement-detail', selectedId, isSampleActive] as const,
    enabled: Boolean(selectedId && !isSampleActive && repository.getAnnouncement),
    queryFn: () => repository.getAnnouncement!(selectedId!),
  });

  const selectedAnnouncement = useMemo(() => {
    const cached = sortedAnnouncements.find((a) => a.id === selectedId) ?? null;
    if (detailQuery.data && detailQuery.data.id === selectedId) return detailQuery.data;
    return cached;
  }, [detailQuery.data, selectedId, sortedAnnouncements]);

  const notifications = useMemo(() => query.data?.notifications ?? [], [query.data?.notifications]);
  const notificationGroups = useMemo(() => groupNotificationsByDay(notifications), [notifications]);
  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => n.isUnread).length,
    [notifications]
  );

  const markReadMutation = useMutation({
    mutationFn: (id: string) => repository.markAsRead(id),
    onSuccess: (_res, id) => {
      isMarkingRef.current = false;
      queryClient.setQueryData<LoadedAnnouncementsCache>(queryKey, (prev) => ({
        announcements: (prev?.announcements ?? []).map((a) =>
          a.id === id ? { ...a, isUnread: false } : a
        ),
        notifications: prev?.notifications ?? [],
      }));
      queryClient.setQueriesData<AnnouncementItemModel>(
        { queryKey: ['announcement-detail', id] },
        (prev) => (prev ? { ...prev, isUnread: false } : prev)
      );
      setMarkReadError(null);
      const msg = 'Marked announcement as read.';
      setMarkReadSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isMarkingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not mark as read.';
      setMarkReadError(msg);
      setMarkReadSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: async () => {
      if (!repository.markAllNotificationsRead) throw new BackendNotConnectedError();
      return repository.markAllNotificationsRead();
    },
    onSuccess: () => {
      isMarkingAllRef.current = false;
      queryClient.setQueryData<LoadedAnnouncementsCache>(queryKey, (prev) => ({
        announcements: prev?.announcements ?? [],
        notifications: (prev?.notifications ?? []).map((n) => ({ ...n, isUnread: false })),
      }));
      void queryClient.invalidateQueries({ queryKey: ['student', 'home'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty', 'home'] });
      setNotifError(null);
      const msg = 'All notifications marked read.';
      setNotifSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isMarkingAllRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not mark notifications read.';
      setNotifError(msg);
      setNotifSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const markSingleNotifMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!repository.markNotificationAsRead) throw new BackendNotConnectedError();
      return repository.markNotificationAsRead(id);
    },
    onSuccess: (_res, id) => {
      queryClient.setQueryData<LoadedAnnouncementsCache>(queryKey, (prev) => ({
        announcements: prev?.announcements ?? [],
        notifications: (prev?.notifications ?? []).map((n) =>
          n.id === id ? { ...n, isUnread: false } : n
        ),
      }));
      void queryClient.invalidateQueries({ queryKey: ['student', 'home'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty', 'home'] });
      setNotifError(null);
    },
    onError: (err) => {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not update notification.';
      setNotifError(msg);
    },
  });

  const createState = useAnnouncementCreate(repository, queryKey, role);
  const manageState = useAnnouncementManage(repository, queryKey, () => {
    setSelectedId(null);
    setMarkReadError(null);
    setMarkReadSuccess(null);
  });

  const errorMessage =
    query.error instanceof Error && query.error.message
      ? query.error.message
      : 'Unable to reach announcements service.';

  return {
    section,
    setSection,
    filter,
    setFilter,
    searchQuery,
    setSearchQuery,
    clearFilters: () => {
      setFilter('all');
      setSearchQuery('');
    },
    announcements: sortedAnnouncements,
    filteredAnnouncements,
    selectedAnnouncement,
    openAnnouncement: (id: string) => {
      setSelectedId(id);
      setMarkReadError(null);
      setMarkReadSuccess(null);
    },
    closeDetail: () => {
      setSelectedId(null);
      setMarkReadError(null);
      setMarkReadSuccess(null);
    },
    markAnnouncementRead: (id: string) => {
      if (isMarkingRef.current || markReadMutation.isPending) return;
      isMarkingRef.current = true;
      setMarkReadError(null);
      setMarkReadSuccess(null);
      markReadMutation.mutate(id);
    },
    isMarkingRead: markReadMutation.isPending,
    markReadError,
    markReadSuccess,
    notifications,
    notificationGroups,
    unreadNotificationCount,
    markNotificationRead: (id: string) => markSingleNotifMutation.mutate(id),
    markAllNotificationsRead: () => {
      if (isMarkingAllRef.current || markAllMutation.isPending) return;
      isMarkingAllRef.current = true;
      setNotifError(null);
      setNotifSuccess(null);
      markAllMutation.mutate();
    },
    isMarkingAllRead: markAllMutation.isPending,
    notifError,
    notifSuccess,
    ...createState,
    ...manageState,
    isSampleActive,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage,
    isEmpty: Boolean(
      query.data && query.data.announcements.length === 0 && query.data.notifications.length === 0
    ),
    refetch: query.refetch,
  };
}
