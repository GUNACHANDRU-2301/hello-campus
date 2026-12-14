import { useNavigation } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  CampusImage,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  HStack,
  OfflineBanner,
  RefreshControl,
  SearchBar,
  Skeleton,
  Tag,
  Text,
  VStack,
  useToast,
} from '../../components';
import { FacultyEventRequestModal } from '../../features/events/FacultyEventRequestModal';
import {
  EVENT_CATEGORY_LABELS,
  computeEventLiveStatus,
  filterMobileEvents,
  formatEventScheduleSummary,
  getEventStatusPresentation,
} from '../../features/events/eventHelpers';
import { useEventsData } from '../../features/events/useEventsData';
import { type FilterChipOption, FilterChipsBar } from '../../features/shared/FilterChipsBar';
import type { EventCategory, EventItemModel, EventRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

type EventsScreenTab = 'today' | 'upcoming' | 'past' | 'requests';

export interface EventsScreenProps {
  readonly repository?: EventRepository;
  readonly isOffline?: boolean;
  readonly route?: {
    readonly params?: {
      readonly initialTab?: EventsScreenTab;
      readonly openCreate?: boolean;
    };
  };
}

/** Campus Events discovery (Today / Upcoming / Past + search/category + live IST statuses) & Faculty requests. */
export function EventsScreen({
  repository,
  isOffline = false,
  route,
}: EventsScreenProps) {
  const navigation = useNavigation();
  const nav = navigation as { navigate: (screen: string, params?: Record<string, unknown>) => void };
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const { showToast } = useToast();

  const state = useEventsData(repository);
  const [tab, setTab] = useState<EventsScreenTab>(route?.params?.initialTab ?? 'today');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<EventCategory | 'all'>('all');
  const [requestModalOpen, setRequestModalOpen] = useState(Boolean(route?.params?.openCreate));

  const tabOptions: readonly FilterChipOption<EventsScreenTab>[] = [
    { label: 'Today', value: 'today', testID: 'events-tab-today' },
    { label: 'Upcoming', value: 'upcoming', testID: 'events-tab-upcoming' },
    { label: 'Past', value: 'past', testID: 'events-tab-past' },
    ...(state.isFaculty
      ? [{ label: 'My Requests', value: 'requests' as const, testID: 'events-tab-requests' }]
      : []),
  ];

  const categories: readonly (EventCategory | 'all')[] = [
    'all',
    'campus',
    'academic',
    'cultural',
    'sports',
    'workshop',
    'seminar',
    'club',
    'placement',
  ];

  const filteredEvents = useMemo(
    () =>
      filterMobileEvents(state.events, {
        tab,
        search,
        category,
        now: state.now,
        currentUserId: state.currentUserId,
      }),
    [category, search, state.currentUserId, state.events, state.now, tab]
  );

  const openDetail = (ev: EventItemModel) => {
    nav.navigate('EventDetails', { eventId: ev.id, initialEvent: ev });
  };

  return (
    <SafeAreaView
      testID="events-screen"
      edges={['left', 'right', 'bottom']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        testID="events-scroll"
        refreshControl={
          <RefreshControl refreshing={state.isRefetching} onRefresh={() => void state.refetch()} />
        }
        contentContainerStyle={{ padding: spacing[16], gap: spacing[16], paddingBottom: spacing[24] }}
      >
        <HStack justify="space-between" wrap="wrap" gap={8}>
          <VStack gap={4}>
            <Text variant="h2">Campus Events</Text>
            <Text variant="caption" tone="secondary">
              Asia/Kolkata (IST) schedule · Live updates
            </Text>
          </VStack>
          {state.isFaculty ? (
            <Button
              testID="events-submit-request-btn"
              label="Submit Event"
              variant="primary"
              size="sm"
              leftIcon="plus"
              onPress={() => setRequestModalOpen(true)}
            />
          ) : null}
        </HStack>

        <OfflineBanner
          visible={isOffline}
          onRetry={() => void state.refetch()}
          testID="events-offline-banner"
        />

        <FilterChipsBar options={tabOptions} value={tab} onChange={setTab} />

        <SearchBar
          testID="events-search-input"
          placeholder="Search events, venues, departments..."
          value={search}
          onChangeText={setSearch}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing[8] }}
        >
          {categories.map((cat) => (
            <Chip
              key={cat}
              testID={`events-cat-chip-${cat}`}
              label={cat === 'all' ? 'All' : EVENT_CATEGORY_LABELS[cat]}
              selected={category === cat}
              onPress={() => setCategory(cat)}
            />
          ))}
        </ScrollView>

        {state.isLoading ? (
          <VStack gap={12} testID="events-loading">
            <Skeleton width="100%" height={96} radius="lg" />
            <Skeleton width="100%" height={96} radius="lg" />
          </VStack>
        ) : state.isError ? (
          <ErrorState
            testID="events-error"
            title="Could not load events"
            message={state.errorMessage}
            onRetry={() => void state.refetch()}
          />
        ) : filteredEvents.length === 0 ? (
          <EmptyState
            testID="events-empty"
            icon="calendar"
            title="No events to show"
            message={
              tab === 'requests'
                ? 'Submit a faculty event request for HOD or Admin review.'
                : 'No published events match your selected filters.'
            }
          />
        ) : (
          <VStack gap={12}>
            {filteredEvents.map((ev) => {
              const liveStatus = computeEventLiveStatus(ev, state.now);
              const pill = getEventStatusPresentation(liveStatus);
              return (
                <Card
                  key={ev.id}
                  testID={`event-card-${ev.id}`}
                  variant="elevated"
                  padding={16}
                  onPress={() => openDetail(ev)}
                >
                  <HStack gap={12} align="flex-start">
                    {ev.poster ? (
                      <CampusImage
                        uri={ev.poster.url}
                        altText={`${ev.title} poster`}
                        style={styles.poster}
                      />
                    ) : null}
                    <VStack gap={8} style={styles.flex}>
                      <HStack gap={8} wrap="wrap">
                        <Tag label={pill.label} tone={pill.tone} size="sm" />
                        <Tag
                          label={EVENT_CATEGORY_LABELS[ev.category] ?? ev.category}
                          tone="neutral"
                          size="sm"
                        />
                        {ev.isAllDay ? <Tag label="All Day" tone="neutral" size="sm" /> : null}
                      </HStack>
                      <Text variant="h3">{ev.title}</Text>
                      <Text variant="caption" tone="secondary">
                        {ev.organizingDepartmentName ?? 'Campus'} · {ev.venue}
                      </Text>
                      <Text variant="caption" tone="secondary">
                        {formatEventScheduleSummary(ev)}
                      </Text>
                      {ev.statusReason ? (
                        <Text variant="caption" tone="warning">
                          Note: {ev.statusReason}
                        </Text>
                      ) : null}
                    </VStack>
                  </HStack>
                </Card>
              );
            })}
          </VStack>
        )}
      </ScrollView>

      {state.isFaculty ? (
        <FacultyEventRequestModal
          visible={requestModalOpen}
          classOptions={state.classOptions}
          isSubmitting={state.isSubmitting}
          apiError={state.submitError}
          onSubmit={async (draft) => {
            await state.submitRequest(draft);
            setRequestModalOpen(false);
            setTab('requests');
            showToast({ tone: 'success', message: 'Event submitted for approval.' });
          }}
          onClose={() => setRequestModalOpen(false)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  poster: {
    width: 72,
    height: 72,
  },
});
