import React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Banner,
  Button,
  CampusImage,
  Card,
  HStack,
  SectionHeader,
  Skeleton,
  Tag,
  Text,
  VStack,
} from '../../components';
import type { EventItemModel } from '../../repositories/types';
import {
  EVENT_CATEGORY_LABELS,
  computeEventLiveStatus,
  formatEventScheduleSummary,
  getEventStatusPresentation,
  sortEventsForHomeDashboard,
} from './eventHelpers';

export interface TodayEventsHomeSectionProps {
  readonly events: readonly EventItemModel[];
  readonly now: Date;
  readonly isLoading?: boolean;
  readonly errorMessage?: string | null;
  readonly onRetry?: () => void;
  readonly onViewAll: () => void;
  readonly onOpenEvent: (event: EventItemModel) => void;
  readonly testIDPrefix?: string;
}

/**
 * Dashboard "Today's Events" section displaying prioritized published events
 * with live IST status computation (no polling) and View All navigation.
 */
export function TodayEventsHomeSection({
  events,
  now,
  isLoading = false,
  errorMessage = null,
  onRetry,
  onViewAll,
  onOpenEvent,
  testIDPrefix = 'home-today-events',
}: TodayEventsHomeSectionProps) {
  const ordered = sortEventsForHomeDashboard(events, now);

  return (
    <VStack gap={8} testID={testIDPrefix}>
      <SectionHeader
        title="Today's Events"
        subtitle={
          ordered.length > 0 ? `${ordered.length} scheduled for today` : 'Campus highlights'
        }
        actionLabel="View all"
        onActionPress={onViewAll}
      />

      {isLoading ? (
        <Card variant="outlined" padding={16} testID={`${testIDPrefix}-loading`}>
          <VStack gap={8}>
            <Skeleton width="60%" height={18} />
            <Skeleton width="85%" height={14} />
          </VStack>
        </Card>
      ) : errorMessage ? (
        <VStack gap={8} testID={`${testIDPrefix}-error`}>
          <Banner tone="danger" title="Events unavailable" message={errorMessage} />
          {onRetry ? (
            <Button
              label="Retry events"
              variant="secondary"
              size="sm"
              onPress={onRetry}
              testID={`${testIDPrefix}-retry`}
            />
          ) : null}
        </VStack>
      ) : ordered.length > 0 ? (
        <VStack gap={12}>
          {ordered.slice(0, 3).map((ev) => {
            const liveStatus = computeEventLiveStatus(ev, now);
            const pill = getEventStatusPresentation(liveStatus);
            return (
              <Card
                key={ev.id}
                variant="elevated"
                padding={16}
                testID={`${testIDPrefix}-card-${ev.id}`}
                onPress={() => onOpenEvent(ev)}
                accessibilityLabel={`${ev.title}, ${pill.label}, ${ev.venue}`}
              >
                <HStack gap={12} align="flex-start">
                  {ev.poster ? (
                    <CampusImage
                      uri={ev.poster.url}
                      altText={`${ev.title} poster`}
                      style={styles.posterThumb}
                      testID={`${testIDPrefix}-poster-${ev.id}`}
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
                    </HStack>
                    <Text variant="title" numberOfLines={2}>
                      {ev.title}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {ev.organizingDepartmentName ?? 'Campus'} · {ev.venue}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {formatEventScheduleSummary(ev)}
                    </Text>
                  </VStack>
                </HStack>
              </Card>
            );
          })}
        </VStack>
      ) : (
        <Card variant="outlined" padding={16} testID={`${testIDPrefix}-empty`}>
          <View>
            <Text variant="bodySmall" tone="secondary">
              No campus events scheduled for today.
            </Text>
          </View>
        </Card>
      )}
    </VStack>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  posterThumb: {
    width: 68,
    height: 68,
  },
});
