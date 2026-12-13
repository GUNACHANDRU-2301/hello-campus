import React from 'react';

import {
  Banner,
  Button,
  Card,
  SectionHeader,
  Select,
  type SelectOption,
  Text,
  TextInput,
  VStack,
} from '../../components';
import type {
  AnnouncementAudience,
  AnnouncementImageItem,
  PickedAnnouncementAttachment,
  UserRole,
} from '../../repositories/types';
import { CreateAnnouncementMediaFields } from './CreateAnnouncementMediaFields';
import type { CreatePriority } from './useAnnouncementCreate';

export interface CreateAnnouncementFormProps {
  readonly title: string;
  readonly body: string;
  readonly audience: AnnouncementAudience;
  readonly targetClassId?: string;
  readonly classOptions?: readonly SelectOption<string>[];
  readonly role?: UserRole;
  readonly priority: CreatePriority;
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
  readonly errors: {
    readonly title?: string;
    readonly body?: string;
    readonly targetClassId?: string;
    readonly registrationUrl?: string;
    readonly eventTime?: string;
  };
  readonly isSubmitting: boolean;
  readonly createError: string | null;
  readonly createSuccess: string | null;
  readonly onChangeTitle: (val: string) => void;
  readonly onChangeBody: (val: string) => void;
  readonly onChangeAudience: (val: AnnouncementAudience) => void;
  readonly onChangeTargetClass?: (val: string) => void;
  readonly onChangePriority: (val: CreatePriority) => void;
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
  readonly onSubmit: () => void;
}

const AUDIENCE_OPTIONS: readonly SelectOption<AnnouncementAudience>[] = [
  { label: 'Class / Batch', value: 'class', subtitle: 'Students in selected section' },
  { label: 'Department', value: 'department', subtitle: 'Department students & staff' },
  { label: 'All Campus', value: 'all', subtitle: 'Campus-wide announcement' },
];

const PRIORITY_OPTIONS: readonly SelectOption<CreatePriority>[] = [
  { label: 'Normal', value: 'normal' },
  { label: 'Important', value: 'important' },
  { label: 'Urgent', value: 'urgent' },
];

/** Faculty/Staff announcement creation shell (permissions, links & images enforced by backend). */
export function CreateAnnouncementForm(props: CreateAnnouncementFormProps) {
  const {
    title,
    body,
    audience,
    targetClassId = '',
    classOptions = [],
    role = 'faculty',
    priority,
    errors,
    isSubmitting,
    createError,
    createSuccess,
    onChangeTitle,
    onChangeBody,
    onChangeAudience,
    onChangeTargetClass,
    onChangePriority,
    onSubmit,
  } = props;
  const audienceOptions =
    role === 'admin' ? AUDIENCE_OPTIONS : AUDIENCE_OPTIONS.filter((o) => o.value === 'class');

  return (
    <VStack gap={16} testID="create-announcement-form">
      <SectionHeader
        title="Publish Announcement"
        subtitle="Audience targeting, permissions, links & images are validated by the backend"
      />

      <Card variant="elevated" padding={16}>
        <VStack gap={12}>
          <TextInput
            testID="create-announcement-title-input"
            label="Title"
            placeholder="e.g. Lab Schedule Update"
            value={title}
            onChangeText={onChangeTitle}
            error={errors.title}
            editable={!isSubmitting}
          />

          <TextInput
            testID="create-announcement-body-input"
            label="Message"
            placeholder="Write announcement details..."
            value={body}
            onChangeText={onChangeBody}
            error={errors.body}
            multiline
            editable={!isSubmitting}
          />

          <Select<AnnouncementAudience>
            testID="create-announcement-audience-select"
            label="Audience"
            value={audience}
            options={audienceOptions}
            onChange={onChangeAudience}
            disabled={isSubmitting || audienceOptions.length <= 1}
          />

          {audience === 'class' && onChangeTargetClass && classOptions.length > 0 ? (
            <Select<string>
              testID="create-announcement-class-select"
              label="Target Class"
              value={targetClassId}
              options={classOptions}
              onChange={onChangeTargetClass}
              error={errors.targetClassId}
              disabled={isSubmitting}
            />
          ) : errors.targetClassId ? (
            <Text variant="caption" tone="danger">
              {errors.targetClassId}
            </Text>
          ) : null}

          <Select<CreatePriority>
            testID="create-announcement-priority-select"
            label="Priority"
            value={priority}
            options={PRIORITY_OPTIONS}
            onChange={onChangePriority}
            disabled={isSubmitting}
          />

          <CreateAnnouncementMediaFields
            images={props.images}
            imageError={props.imageError}
            attachments={props.attachments}
            attachmentError={props.attachmentError}
            onPickAttachment={props.onPickAttachment}
            onRemoveAttachment={props.onRemoveAttachment}
            registrationUrl={props.registrationUrl}
            hasRegistrationDeadline={props.hasRegistrationDeadline}
            registrationDeadline={props.registrationDeadline}
            hasEventSchedule={props.hasEventSchedule}
            eventDate={props.eventDate}
            eventStartTime={props.eventStartTime}
            eventEndTime={props.eventEndTime}
            venue={props.venue}
            urlError={errors.registrationUrl}
            eventTimeError={errors.eventTime}
            disabled={isSubmitting}
            onPickImages={props.onPickImages}
            onRemoveImage={props.onRemoveImage}
            onChangeAltText={props.onChangeAltText}
            onChangeRegistrationUrl={props.onChangeRegistrationUrl}
            onToggleDeadline={props.onToggleDeadline}
            onChangeDeadline={props.onChangeDeadline}
            onToggleEvent={props.onToggleEvent}
            onChangeEventDate={props.onChangeEventDate}
            onChangeStartTime={props.onChangeStartTime}
            onChangeEndTime={props.onChangeEndTime}
            onChangeVenue={props.onChangeVenue}
          />

          <Text variant="caption" tone="secondary">
            Push notifications (FCM) require a custom dev build and are not sent from Expo Go.
          </Text>

          {createError ? (
            <Banner
              testID="create-announcement-error"
              tone="danger"
              title="Could not publish announcement"
              message={createError}
            />
          ) : null}

          {createSuccess ? (
            <Banner
              testID="create-announcement-success"
              tone="success"
              title="Announcement published"
              message={createSuccess}
            />
          ) : null}

          <Button
            testID="publish-announcement-btn"
            variant="primary"
            label="Publish Announcement"
            loading={isSubmitting}
            disabled={isSubmitting}
            onPress={onSubmit}
          />
        </VStack>
      </Card>
    </VStack>
  );
}
