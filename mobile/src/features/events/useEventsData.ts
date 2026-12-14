import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchFacultyClassOptions } from '../../repositories/announcementApiRepository';
import { defaultEventRepository } from '../../repositories/campusRepositories';
import type {
  CourseSelectOption,
  CreateEventRequestInput,
  EventItemModel,
  EventRepository,
} from '../../repositories/types';
import { useSessionStore } from '../../store/sessionStore';
import { useIstLiveClock } from '../shared/useIstLiveClock';

export function useEventsData(
  repository: EventRepository = defaultEventRepository
) {
  const queryClient = useQueryClient();
  const session = useSessionStore((s) => s.session);
  const role = session?.user.role ?? 'student';
  const isFaculty = role === 'faculty';

  const eventsQuery = useQuery<readonly EventItemModel[]>({
    queryKey: ['events', 'list'],
    queryFn: () => repository.listEvents({ filter: 'all' }),
  });

  const classOptionsQuery = useQuery<readonly CourseSelectOption[]>({
    queryKey: ['events', 'faculty-class-options'],
    enabled: isFaculty,
    queryFn: () =>
      repository.listClassOptions
        ? repository.listClassOptions()
        : fetchFacultyClassOptions(),
  });

  const { now, ist } = useIstLiveClock({
    onDateChange: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onForeground: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  const submitMutation = useMutation({
    mutationFn: (input: CreateEventRequestInput) => {
      if (!repository.createEventRequest) {
        return Promise.reject(new Error('Event request submission unavailable.'));
      }
      return repository.createEventRequest(input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  const errorMessage = useMemo(
    () =>
      eventsQuery.error instanceof Error && eventsQuery.error.message
        ? eventsQuery.error.message
        : 'Unable to load campus events.',
    [eventsQuery.error]
  );

  return {
    now,
    todayIstDate: ist.dateStr,
    events: eventsQuery.data ?? [],
    isLoading: eventsQuery.isLoading,
    isRefetching: eventsQuery.isRefetching && !eventsQuery.isLoading,
    isError: eventsQuery.isError,
    errorMessage,
    isFaculty,
    currentUserId: session?.user.id,
    classOptions: classOptionsQuery.data ?? [],
    refetch: eventsQuery.refetch,
    submitRequest: submitMutation.mutateAsync,
    isSubmitting: submitMutation.isPending,
    submitError:
      submitMutation.error instanceof Error ? submitMutation.error.message : null,
  };
}
