import React, { useState } from 'react';
import { Linking } from 'react-native';

import {
  Banner,
  Button,
  Card,
  HStack,
  SectionHeader,
  Tag,
  type TagTone,
  Text,
  VStack,
} from '../../components';
import type {
  AnnouncementItemModel,
  AnnouncementPriority,
  UpdateAnnouncementInput,
} from '../../repositories/types';
import { isDeadlinePassed, parseSafeHttpsUrl } from '../../utils/urlValidator';
import { formatShortMonthDay } from '../shared/dateFormat';
import { AnnouncementAttachmentsList } from './AnnouncementAttachmentsList';
import { AnnouncementDetailManageSection } from './AnnouncementDetailManageSection';
import { AnnouncementImageCarousel } from './AnnouncementImageCarousel';
import {
  AnnouncementEventInfoCard,
  ExternalLinkConfirmModal,
  ImageZoomModal,
} from './AnnouncementModals';

export interface AnnouncementDetailViewProps {
  readonly announcement: AnnouncementItemModel;
  readonly isMarkingRead: boolean;
  readonly markReadError: string | null;
  readonly markReadSuccess: string | null;
  readonly canManage?: boolean;
  readonly isUpdating?: boolean;
  readonly editError?: string | null;
  readonly isDeleting?: boolean;
  readonly deleteError?: string | null;
  readonly onBack: () => void;
  readonly onMarkAsRead: () => void;
  readonly onSaveEdit?: (input: UpdateAnnouncementInput) => Promise<boolean>;
  readonly onConfirmDelete?: () => void;
  readonly onClearManageErrors?: () => void;
}

const PRIORITY_BADGE: Record<
  AnnouncementPriority,
  { readonly label: string; readonly tone: TagTone }
> = {
  normal: { label: 'Normal', tone: 'neutral' },
  important: { label: 'Important', tone: 'warning' },
  high: { label: 'Important', tone: 'warning' },
  urgent: { label: 'Urgent', tone: 'danger' },
};

/** Full announcement detail view: image carousel with zoom, event info, safe external registration, mark-read. */
export function AnnouncementDetailView({
  announcement,
  isMarkingRead,
  markReadError,
  markReadSuccess,
  canManage = false,
  isUpdating = false,
  editError = null,
  isDeleting = false,
  deleteError = null,
  onBack,
  onMarkAsRead,
  onSaveEdit,
  onConfirmDelete,
  onClearManageErrors,
}: AnnouncementDetailViewProps) {
  const [zoomedIdx, setZoomedIdx] = useState<number | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);

  const priorityMeta = PRIORITY_BADGE[announcement.priority];
  const images = (announcement.images ?? []).slice(0, 3);
  const attachments = (announcement.attachments ?? []).slice(0, 5);
  const zoomedImage = zoomedIdx !== null ? (images[zoomedIdx] ?? null) : null;
  const safeLink = parseSafeHttpsUrl(announcement.registrationUrl);
  const deadlineClosed = isDeadlinePassed(announcement.registrationDeadlineIso);
  const hasEventInfo = Boolean(
    announcement.eventStartIso || announcement.venue || announcement.registrationDeadlineIso
  );

  const handleConfirmExternal = () => {
    setConfirmVisible(false);
    const verified = parseSafeHttpsUrl(announcement.registrationUrl);
    if (!verified) return;
    void Linking.openURL(verified.href);
  };

  return (
    <VStack gap={16} testID="announcement-detail-view">
      <HStack justify="space-between" wrap="wrap" gap={8}>
        <Button
          testID="announcement-detail-back-btn"
          variant="ghost"
          size="sm"
          label="All announcements"
          leftIcon="chevron-left"
          onPress={onBack}
        />
        <Tag
          testID="announcement-detail-read-status"
          label={announcement.isUnread ? 'Unread' : 'Read'}
          tone={announcement.isUnread ? 'lime' : 'success'}
          icon={announcement.isUnread ? 'bell' : 'check-circle-2'}
          size="sm"
        />
      </HStack>

      <AnnouncementImageCarousel images={images} onPressImage={setZoomedIdx} />

      <AnnouncementAttachmentsList attachments={attachments} />

      <Card variant="elevated" padding={16}>
        <VStack gap={12}>
          <HStack gap={8} wrap="wrap">
            {announcement.isPinned ? (
              <Tag label="Pinned" tone="lime" icon="sparkles" size="sm" />
            ) : null}
            <Tag label={priorityMeta.label} tone={priorityMeta.tone} size="sm" />
            <Tag label={announcement.category.toUpperCase()} tone="neutral" size="sm" />
            {announcement.audience ? (
              <Tag label={`Audience: ${announcement.audience}`} tone="info" size="sm" />
            ) : null}
            {announcement.isEdited ? (
              <Tag testID="announcement-edited-tag" label="Edited" tone="neutral" size="sm" />
            ) : null}
          </HStack>

          <Text variant="h2">{announcement.title}</Text>
          <Text variant="caption" tone="secondary">
            {announcement.authorName ? `${announcement.authorName} · ` : ''}
            Published {formatShortMonthDay(announcement.publishedAtIso, 'Recent')}
          </Text>
          <Text variant="body">{announcement.body}</Text>
        </VStack>
      </Card>

      {hasEventInfo ? (
        <AnnouncementEventInfoCard
          eventStartIso={announcement.eventStartIso}
          eventEndIso={announcement.eventEndIso}
          venue={announcement.venue}
          registrationDeadlineIso={announcement.registrationDeadlineIso}
        />
      ) : null}

      {safeLink ? (
        deadlineClosed ? (
          <Button
            testID="announcement-register-closed-btn"
            variant="secondary"
            label="Registration closed"
            leftIcon="clock-3"
            disabled
          />
        ) : (
          <Button
            testID="announcement-register-btn"
            variant="primary"
            label="Register now"
            rightIcon="external-link"
            onPress={() => setConfirmVisible(true)}
          />
        )
      ) : null}

      {markReadError ? (
        <Banner
          testID="announcement-mark-read-error"
          tone="danger"
          title="Could not mark as read"
          message={markReadError}
        />
      ) : null}

      {markReadSuccess ? (
        <Banner
          testID="announcement-mark-read-success"
          tone="success"
          title="Read receipt saved"
          message={markReadSuccess}
        />
      ) : null}

      {announcement.isUnread ? (
        <VStack gap={8}>
          <SectionHeader title="Confirmation" />
          <Button
            testID="announcement-mark-read-btn"
            variant="secondary"
            label="Mark as read"
            leftIcon="check-circle-2"
            loading={isMarkingRead}
            disabled={isMarkingRead}
            onPress={onMarkAsRead}
          />
        </VStack>
      ) : null}

      <AnnouncementDetailManageSection
        announcement={announcement}
        canManage={canManage}
        isEditing={isEditing}
        setIsEditing={setIsEditing}
        deleteVisible={deleteVisible}
        setDeleteVisible={setDeleteVisible}
        isUpdating={isUpdating}
        editError={editError}
        isDeleting={isDeleting}
        deleteError={deleteError}
        onSaveEdit={onSaveEdit}
        onConfirmDelete={onConfirmDelete}
        onClearManageErrors={onClearManageErrors}
      />

      <ImageZoomModal image={zoomedImage} onClose={() => setZoomedIdx(null)} />
      <ExternalLinkConfirmModal
        visible={confirmVisible && safeLink !== null}
        domain={safeLink?.hostname ?? ''}
        onCancel={() => setConfirmVisible(false)}
        onConfirm={handleConfirmExternal}
      />
    </VStack>
  );
}
