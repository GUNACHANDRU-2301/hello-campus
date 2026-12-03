import React from 'react';
import { StyleSheet } from 'react-native';

import {
  Banner,
  Button,
  CampusImage,
  Card,
  HStack,
  Icon,
  Modal,
  SectionHeader,
  Tag,
  Text,
  VStack,
} from '../../components';
import type { AnnouncementImageItem } from '../../repositories/types';
import { formatShortMonthDay } from '../shared/dateFormat';

export interface ImageZoomModalProps {
  readonly image: AnnouncementImageItem | null;
  readonly onClose: () => void;
}

/** Full-screen-style centered modal viewer for zooming an announcement image. */
export function ImageZoomModal({ image, onClose }: ImageZoomModalProps) {
  return (
    <Modal
      testID="announcement-image-zoom-modal"
      visible={image !== null}
      onClose={onClose}
      title={image?.altText?.trim() || 'Image Preview'}
      footer={<Button variant="secondary" label="Close" fullWidth onPress={onClose} />}
    >
      {image ? (
        <VStack gap={12}>
          <CampusImage
            testID="announcement-zoomed-image"
            uri={image.url}
            altText={image.altText}
            fallbackLabel="Zoomed announcement image"
            contentFit="contain"
            style={styles.zoomed}
          />
          {image.altText ? (
            <Text variant="bodySmall" tone="secondary">
              {image.altText}
            </Text>
          ) : null}
        </VStack>
      ) : null}
    </Modal>
  );
}

export interface ExternalLinkConfirmModalProps {
  readonly visible: boolean;
  readonly domain: string;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/** Explicit domain confirmation modal warning users never to enter college credentials externally. */
export function ExternalLinkConfirmModal({
  visible,
  domain,
  onCancel,
  onConfirm,
}: ExternalLinkConfirmModalProps) {
  return (
    <Modal
      testID="external-link-confirm-modal"
      visible={visible}
      onClose={onCancel}
      title="You are leaving HELLO CAMPUS"
      footer={
        <HStack gap={12} justify="space-between">
          <Button
            testID="external-link-cancel-btn"
            variant="secondary"
            label="Cancel"
            onPress={onCancel}
          />
          <Button
            testID="external-link-continue-btn"
            variant="primary"
            label="Continue"
            rightIcon="external-link"
            onPress={onConfirm}
          />
        </HStack>
      }
    >
      <VStack gap={12}>
        <Tag label={domain} tone="info" icon="external-link" size="sm" />
        <Banner
          tone="warning"
          title="Security reminder"
          message="Do not enter your college password or OTP on external sites."
        />
      </VStack>
    </Modal>
  );
}

function formatTimeHm(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export interface EventInfoCardProps {
  readonly eventStartIso?: string;
  readonly eventEndIso?: string;
  readonly venue?: string;
  readonly registrationDeadlineIso?: string;
}

/** Read-only event schedule, venue, and registration deadline card. */
export function AnnouncementEventInfoCard({
  eventStartIso,
  eventEndIso,
  venue,
  registrationDeadlineIso,
}: EventInfoCardProps) {
  const startTime = formatTimeHm(eventStartIso);
  const endTime = formatTimeHm(eventEndIso);
  const timeRange = startTime && endTime ? `${startTime}–${endTime}` : startTime || '';

  return (
    <Card variant="outlined" padding={16} testID="announcement-event-info-card">
      <VStack gap={8}>
        <SectionHeader title="Event Details" />
        {eventStartIso ? (
          <HStack gap={8}>
            <Icon name="calendar" size="xs" tone="accent" />
            <Text variant="bodySmall">
              {formatShortMonthDay(eventStartIso)}
              {timeRange ? ` · ${timeRange}` : ''}
            </Text>
          </HStack>
        ) : null}
        {venue ? (
          <HStack gap={8}>
            <Icon name="info" size="xs" tone="accent" />
            <Text variant="bodySmall">Venue: {venue}</Text>
          </HStack>
        ) : null}
        {registrationDeadlineIso ? (
          <HStack gap={8}>
            <Icon name="clock-3" size="xs" tone="secondary" />
            <Text variant="caption" tone="secondary">
              Registration deadline: {formatShortMonthDay(registrationDeadlineIso)}
            </Text>
          </HStack>
        ) : null}
      </VStack>
    </Card>
  );
}

const styles = StyleSheet.create({
  zoomed: {
    width: '100%',
    height: 260,
  },
});
