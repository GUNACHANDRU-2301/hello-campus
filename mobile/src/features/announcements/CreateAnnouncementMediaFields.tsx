import React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Banner,
  Button,
  CampusImage,
  DatePicker,
  HStack,
  IconButton,
  Switch,
  Text,
  TextInput,
  VStack,
} from '../../components';
import type {
  AnnouncementImageItem,
  PickedAnnouncementAttachment,
} from '../../repositories/types';
import { MAX_ANNOUNCEMENT_IMAGES } from '../shared/imagePicker';
import { CreateAnnouncementAttachmentsField } from './CreateAnnouncementAttachmentsField';

export interface CreateAnnouncementMediaFieldsProps {
  readonly images: readonly AnnouncementImageItem[];
  readonly imageError: string | null;
  readonly attachments?: readonly PickedAnnouncementAttachment[];
  readonly attachmentError?: string | null;
  readonly onPickAttachment?: () => void;
  readonly onRemoveAttachment?: (index: number) => void;
  readonly registrationUrl: string;
  readonly hasRegistrationDeadline: boolean;
  readonly registrationDeadline: Date;
  readonly hasEventSchedule: boolean;
  readonly eventDate: Date;
  readonly eventStartTime: string;
  readonly eventEndTime: string;
  readonly venue: string;
  readonly urlError?: string;
  readonly eventTimeError?: string;
  readonly disabled: boolean;
  readonly onPickImages: () => void;
  readonly onRemoveImage: (index: number) => void;
  readonly onChangeAltText: (index: number, altText: string) => void;
  readonly onChangeRegistrationUrl: (val: string) => void;
  readonly onToggleDeadline: (val: boolean) => void;
  readonly onChangeDeadline: (d: Date) => void;
  readonly onToggleEvent: (val: boolean) => void;
  readonly onChangeEventDate: (d: Date) => void;
  readonly onChangeStartTime: (val: string) => void;
  readonly onChangeEndTime: (val: string) => void;
  readonly onChangeVenue: (val: string) => void;
}

/** Optional images (up to 3), event schedule, venue, and HTTPS registration link fields. */
export function CreateAnnouncementMediaFields({
  images,
  imageError,
  registrationUrl,
  hasRegistrationDeadline,
  registrationDeadline,
  hasEventSchedule,
  eventDate,
  eventStartTime,
  eventEndTime,
  venue,
  urlError,
  eventTimeError,
  disabled,
  onPickImages,
  onRemoveImage,
  onChangeAltText,
  attachments = [],
  attachmentError = null,
  onPickAttachment,
  onRemoveAttachment,
  onChangeRegistrationUrl,
  onToggleDeadline,
  onChangeDeadline,
  onToggleEvent,
  onChangeEventDate,
  onChangeStartTime,
  onChangeEndTime,
  onChangeVenue,
}: CreateAnnouncementMediaFieldsProps) {
  return (
    <VStack gap={12}>
      <VStack gap={8}>
        <HStack justify="space-between">
          <Text variant="label">
            Images ({images.length}/{MAX_ANNOUNCEMENT_IMAGES})
          </Text>
          <Text variant="caption" tone="secondary">
            JPG/PNG/WEBP · max 5 MB
          </Text>
        </HStack>

        <Button
          testID="create-announcement-add-image-btn"
          variant="secondary"
          size="md"
          label={`Add images (${images.length}/${MAX_ANNOUNCEMENT_IMAGES})`}
          leftIcon="plus"
          disabled={disabled || images.length >= MAX_ANNOUNCEMENT_IMAGES}
          onPress={onPickImages}
        />

        {imageError ? (
          <Banner testID="create-announcement-image-error" tone="danger" title={imageError} />
        ) : null}

        {images.map((img, idx) => (
          <VStack key={`${img.url}-${idx}`} gap={8} testID={`draft-image-row-${idx}`}>
            <HStack gap={12}>
              <CampusImage
                testID={`draft-image-preview-${idx}`}
                uri={img.url}
                altText={img.altText}
                fallbackLabel={`Selected image ${idx + 1}`}
                style={styles.thumb}
              />
              <View style={styles.flex}>
                <TextInput
                  testID={`draft-image-alt-${idx}`}
                  label={`Alt text (image ${idx + 1})`}
                  placeholder="Optional image description"
                  value={img.altText ?? ''}
                  onChangeText={(val) => onChangeAltText(idx, val)}
                  editable={!disabled}
                />
              </View>
              <IconButton
                testID={`draft-image-remove-${idx}`}
                icon="trash-2"
                variant="surface"
                accessibilityLabel={`Remove image ${idx + 1}`}
                onPress={() => onRemoveImage(idx)}
                disabled={disabled}
              />
            </HStack>
          </VStack>
        ))}
      </VStack>

      {onPickAttachment && onRemoveAttachment ? (
        <CreateAnnouncementAttachmentsField
          attachments={attachments}
          attachmentError={attachmentError}
          disabled={disabled}
          onPickAttachment={onPickAttachment}
          onRemoveAttachment={onRemoveAttachment}
        />
      ) : null}

      <TextInput
        testID="create-announcement-venue-input"
        label="Venue (optional)"
        placeholder="e.g. Main Auditorium"
        value={venue}
        onChangeText={onChangeVenue}
        editable={!disabled}
      />

      <Switch
        testID="create-announcement-event-toggle"
        label="Include event date & time"
        value={hasEventSchedule}
        disabled={disabled}
        onValueChange={onToggleEvent}
      />

      {hasEventSchedule ? (
        <VStack gap={8}>
          <DatePicker
            testID="create-announcement-event-date"
            label="Event Date"
            value={eventDate}
            onChange={onChangeEventDate}
            disabled={disabled}
          />
          <HStack gap={12}>
            <View style={styles.flex}>
              <TextInput
                testID="create-announcement-start-time"
                label="Start (24h)"
                placeholder="10:00"
                value={eventStartTime}
                onChangeText={onChangeStartTime}
                editable={!disabled}
              />
            </View>
            <View style={styles.flex}>
              <TextInput
                testID="create-announcement-end-time"
                label="End (24h)"
                placeholder="12:00"
                value={eventEndTime}
                onChangeText={onChangeEndTime}
                editable={!disabled}
              />
            </View>
          </HStack>
          {eventTimeError ? (
            <Text variant="caption" tone="danger">
              {eventTimeError}
            </Text>
          ) : null}
        </VStack>
      ) : null}

      <TextInput
        testID="create-announcement-register-url-input"
        label="Registration link (optional, https:// only)"
        placeholder="https://events.campus.edu/register"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        value={registrationUrl}
        onChangeText={onChangeRegistrationUrl}
        error={urlError}
        editable={!disabled}
      />

      {registrationUrl.trim().length > 0 ? (
        <VStack gap={8}>
          <Switch
            testID="create-announcement-deadline-toggle"
            label="Set registration deadline"
            value={hasRegistrationDeadline}
            disabled={disabled}
            onValueChange={onToggleDeadline}
          />
          {hasRegistrationDeadline ? (
            <DatePicker
              testID="create-announcement-deadline-picker"
              label="Registration Deadline"
              value={registrationDeadline}
              onChange={onChangeDeadline}
              disabled={disabled}
            />
          ) : null}
        </VStack>
      ) : null}
    </VStack>
  );
}

const styles = StyleSheet.create({
  thumb: {
    width: 64,
    height: 64,
  },
  flex: {
    flex: 1,
  },
});
