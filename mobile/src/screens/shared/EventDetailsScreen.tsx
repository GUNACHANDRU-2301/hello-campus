import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { Linking, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Banner,
  Button,
  CampusImage,
  Card,
  ErrorState,
  HStack,
  Skeleton,
  Tag,
  Text,
  VStack,
  useToast,
} from '../../components';
import { AnnouncementAttachmentsList } from '../../features/announcements/AnnouncementAttachmentsList';
import {
  EVENT_CATEGORY_LABELS,
  computeEventLiveStatus,
  formatEventScheduleSummary,
  getEventStatusPresentation,
} from '../../features/events/eventHelpers';
import { useIstLiveClock } from '../../features/shared/useIstLiveClock';
import { defaultEventRepository } from '../../repositories/campusRepositories';
import type { EventItemModel, EventRepository } from '../../repositories/types';
import { useTheme } from '../../theme';
import { validateOptionalHttpsUrl } from '../../utils/urlValidator';

export interface EventDetailsScreenProps {
  readonly repository?: EventRepository;
  readonly route?: {
    readonly params?: {
      readonly eventId: string;
      readonly initialEvent?: EventItemModel;
    };
  };
}

/**
 * Full Campus Event detail screen showing authenticated poster & attachments,
 * live IST status transitions, registration HTTPS validation, and graceful 403/404 handling.
 */
export function EventDetailsScreen({
  repository = defaultEventRepository,
  route,
}: EventDetailsScreenProps) {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { colors, spacing } = theme;
  const { showToast } = useToast();
  const { now } = useIstLiveClock();

  const eventId = route?.params?.eventId ?? '';
  const initialEvent = route?.params?.initialEvent;

  const query = useQuery<EventItemModel>({
    queryKey: ['events', 'detail', eventId],
    enabled: Boolean(eventId),
    initialData: initialEvent,
    queryFn: () => repository.getEventById(eventId),
  });

  const ev = query.data;

  const handleOpenRegistration = async (rawUrl: string) => {
    const err = validateOptionalHttpsUrl(rawUrl);
    if (err) {
      showToast({ tone: 'danger', message: err });
      return;
    }
    try {
      await Linking.openURL(rawUrl);
    } catch {
      showToast({ tone: 'danger', message: 'Unable to open registration link.' });
    }
  };

  return (
    <SafeAreaView
      testID="event-details-screen"
      edges={['left', 'right', 'bottom']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={{ padding: spacing[16], gap: spacing[16], paddingBottom: spacing[24] }}
      >
        {query.isLoading && !ev ? (
          <VStack gap={12} testID="event-details-loading">
            <Skeleton width="100%" height={180} radius="lg" />
            <Skeleton width="70%" height={24} />
            <Skeleton width="100%" height={80} />
          </VStack>
        ) : query.isError && !ev ? (
          <ErrorState
            testID="event-details-error"
            title="Event unavailable"
            message={
              query.error instanceof Error && query.error.message
                ? query.error.message
                : 'This event may have been removed or is outside your access scope.'
            }
            onRetry={() => void query.refetch()}
          />
        ) : !ev ? (
          <ErrorState
            testID="event-details-missing"
            title="Event not found"
            message="Unable to locate the requested campus event."
            onRetry={() => navigation.goBack()}
          />
        ) : (
          <VStack gap={16}>
            {ev.poster ? (
              <CampusImage
                uri={ev.poster.url}
                altText={`${ev.title} poster`}
                style={styles.posterHero}
                testID="event-details-poster"
              />
            ) : null}

            {(() => {
              const live = computeEventLiveStatus(ev, now);
              const pill = getEventStatusPresentation(live);
              return (
                <VStack gap={8}>
                  <HStack gap={8} wrap="wrap">
                    <Tag
                      label={pill.label}
                      tone={pill.tone}
                      size="sm"
                      testID="event-details-status-tag"
                    />
                    <Tag
                      label={EVENT_CATEGORY_LABELS[ev.category] ?? ev.category}
                      tone="neutral"
                      size="sm"
                    />
                    {ev.isAllDay ? <Tag label="All Day" tone="neutral" size="sm" /> : null}
                    {ev.isMultiDay ? <Tag label="Multi-day" tone="neutral" size="sm" /> : null}
                  </HStack>
                  <Text variant="h1" testID="event-details-title">
                    {ev.title}
                  </Text>
                </VStack>
              );
            })()}

            {ev.statusReason ? (
              <Banner
                testID="event-details-status-reason"
                tone={ev.workflowStatus === 'cancelled' ? 'danger' : 'warning'}
                title={
                  ev.workflowStatus === 'cancelled'
                    ? 'Event Cancelled'
                    : ev.workflowStatus === 'postponed'
                      ? 'Event Postponed'
                      : 'Reviewer Note'
                }
                message={ev.statusReason}
              />
            ) : null}

            <Card variant="outlined" padding={16}>
              <VStack gap={8}>
                <Text variant="bodySmall" testID="event-details-dept">
                  Department: {ev.organizingDepartmentName ?? 'Campus Administration'}
                </Text>
                <Text variant="bodySmall" testID="event-details-venue">
                  Venue: {ev.venue}
                </Text>
                <Text variant="bodySmall" testID="event-details-schedule">
                  Schedule: {formatEventScheduleSummary(ev)}
                </Text>
              </VStack>
            </Card>

            <VStack gap={8}>
              <Text variant="h3">About this event</Text>
              <Text variant="body" testID="event-details-description">
                {ev.description}
              </Text>
            </VStack>

            {ev.registrationUrl && !validateOptionalHttpsUrl(ev.registrationUrl) ? (
              <Button
                testID="event-details-register-btn"
                label="Open Registration Link"
                variant="primary"
                leftIcon="external-link"
                onPress={() => void handleOpenRegistration(ev.registrationUrl!)}
              />
            ) : null}

            <AnnouncementAttachmentsList attachments={ev.attachments} />
          </VStack>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  posterHero: {
    width: '100%',
    height: 190,
  },
});
