import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  Banner,
  Button,
  Chip,
  DatePicker,
  HStack,
  Modal,
  Select,
  type SelectOption,
  Switch,
  Text,
  TextInput,
  VStack,
} from '../../components';
import type {
  CourseSelectOption,
  CreateEventRequestInput,
  EventCategory,
  EventVisibility,
  PickedAnnouncementAttachment,
} from '../../repositories/types';
import { pickDocumentFile } from '../shared/documentPicker';
import { pickAndCompressAnnouncementImages } from '../shared/imagePicker';
import { getIstNowParts } from '../shared/istClock';
import { EVENT_CATEGORY_LABELS, validateFacultyEventDraft } from './eventHelpers';

const MAX_MOBILE_EVENT_ATTACHMENTS = 5;

const CATEGORY_OPTIONS: readonly SelectOption<EventCategory>[] = (
  Object.keys(EVENT_CATEGORY_LABELS) as EventCategory[]
).map((value) => ({ value, label: EVENT_CATEGORY_LABELS[value] }));

const VISIBILITY_OPTIONS: readonly SelectOption<EventVisibility>[] = [
  { value: 'department', label: 'My Department' },
  { value: 'class', label: 'Selected Taught Class' },
  { value: 'college', label: 'College-wide (requires approval)' },
];

export interface FacultyEventRequestModalProps {
  readonly visible: boolean;
  readonly classOptions: readonly CourseSelectOption[];
  readonly isSubmitting: boolean;
  readonly apiError: string | null;
  readonly onSubmit: (input: CreateEventRequestInput) => Promise<void>;
  readonly onClose: () => void;
}

/** Modal form allowing faculty to submit event requests for HOD/Admin approval (never self-approved). */
export function FacultyEventRequestModal({
  visible,
  classOptions,
  isSubmitting,
  apiError,
  onSubmit,
  onClose,
}: FacultyEventRequestModalProps) {
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<EventCategory>('academic');
  const [visibility, setVisibility] = useState<EventVisibility>('department');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [isAllDay, setIsAllDay] = useState(false);
  const [startDate, setStartDate] = useState<Date>(() => new Date());
  const [endDate, setEndDate] = useState<Date>(() => new Date());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [poster, setPoster] = useState<{
    readonly uri: string;
    readonly name: string;
    readonly mimeType: string;
  } | null>(null);
  const [attachments, setAttachments] = useState<readonly PickedAnnouncementAttachment[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const handlePickPoster = async () => {
    setMediaError(null);
    const res = await pickAndCompressAnnouncementImages(1);
    if (res.error) setMediaError(res.error);
    if (res.images[0]) {
      const uri = res.images[0].url;
      setPoster({ uri, name: 'poster.jpg', mimeType: 'image/jpeg' });
    }
  };

  const handlePickAttachment = async () => {
    setMediaError(null);
    if (attachments.length >= MAX_MOBILE_EVENT_ATTACHMENTS) {
      setMediaError(`Maximum ${MAX_MOBILE_EVENT_ATTACHMENTS} attachments allowed.`);
      return;
    }
    const picked = await pickDocumentFile();
    if (picked) {
      setAttachments((prev) => [...prev, picked]);
    }
  };

  const handleSubmit = async () => {
    const startIst = getIstNowParts(startDate).dateStr;
    const endIst = getIstNowParts(endDate).dateStr;
    const draft: CreateEventRequestInput = {
      title: title.trim(),
      description: description.trim(),
      category,
      venue: venue.trim(),
      visibility,
      ...(visibility === 'class' ? { targetClassIds: selectedClassIds } : {}),
      startDate: startIst,
      endDate: endIst < startIst ? startIst : endIst,
      isAllDay,
      ...(isAllDay ? {} : { startTime: startTime.trim(), endTime: endTime.trim() }),
      ...(registrationUrl.trim() ? { registrationUrl: registrationUrl.trim() } : {}),
      ...(poster
        ? { posterUri: poster.uri, posterName: poster.name, posterMimeType: poster.mimeType }
        : {}),
      attachments,
    };

    const errs = validateFacultyEventDraft(draft);
    const firstErr =
      errs.title ??
      errs.venue ??
      errs.description ??
      errs.schedule ??
      errs.registrationUrl ??
      errs.targetClassIds ??
      null;
    if (firstErr) {
      setLocalError(firstErr);
      return;
    }
    setLocalError(null);
    await onSubmit(draft);
  };

  const errMsg = localError ?? mediaError ?? apiError;

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title="Submit Event Request"
      testID="faculty-event-request-modal"
      footer={
        <HStack gap={8} justify="flex-end">
          <Button
            label="Cancel"
            variant="secondary"
            disabled={isSubmitting}
            onPress={onClose}
          />
          <Button
            testID="faculty-event-submit-btn"
            label="Submit for Approval"
            variant="primary"
            loading={isSubmitting}
            disabled={isSubmitting}
            onPress={() => void handleSubmit()}
          />
        </HStack>
      }
    >
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <VStack gap={12}>
          <Banner
            tone="info"
            title="HOD / Admin review required"
            message="Faculty submissions enter Pending Approval and are published after manager approval."
          />
          {errMsg ? (
            <Banner
              testID="faculty-event-form-error"
              tone="danger"
              title="Check event details"
              message={errMsg}
            />
          ) : null}

          <TextInput
            testID="faculty-event-title"
            label="Event Title"
            placeholder="e.g., Robotics Symposium"
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            testID="faculty-event-venue"
            label="Venue"
            placeholder="e.g., Seminar Hall 2"
            value={venue}
            onChangeText={setVenue}
          />
          <TextInput
            testID="faculty-event-description"
            label="Description"
            placeholder="Event overview and speaker details"
            value={description}
            onChangeText={setDescription}
            multiline
          />
          <Select
            testID="faculty-event-category"
            label="Category"
            value={category}
            options={CATEGORY_OPTIONS}
            onChange={setCategory}
          />
          <Select
            testID="faculty-event-visibility"
            label="Visibility"
            value={visibility}
            options={VISIBILITY_OPTIONS}
            onChange={setVisibility}
          />
          {visibility === 'class' ? (
            <VStack gap={8}>
              <Text variant="label">Target Taught Classes</Text>
              <HStack gap={8} wrap="wrap">
                {classOptions.map((opt) => {
                  const selected = selectedClassIds.includes(opt.value);
                  return (
                    <Chip
                      key={opt.value}
                      label={opt.label}
                      selected={selected}
                      onPress={() =>
                        setSelectedClassIds((prev) =>
                          prev.includes(opt.value)
                            ? prev.filter((id) => id !== opt.value)
                            : [...prev, opt.value]
                        )
                      }
                    />
                  );
                })}
              </HStack>
            </VStack>
          ) : null}

          <Switch
            testID="faculty-event-allday"
            label="All-day event (IST)"
            value={isAllDay}
            onValueChange={setIsAllDay}
          />
          <DatePicker
            testID="faculty-event-start-date"
            label="Start Date (IST)"
            value={startDate}
            onChange={setStartDate}
          />
          <DatePicker
            testID="faculty-event-end-date"
            label="End Date (IST)"
            value={endDate}
            onChange={setEndDate}
          />
          {!isAllDay ? (
            <HStack gap={8}>
              <View style={styles.flex}>
                <TextInput
                  testID="faculty-event-start-time"
                  label="Start Time (IST 24h)"
                  placeholder="10:00"
                  value={startTime}
                  onChangeText={setStartTime}
                />
              </View>
              <View style={styles.flex}>
                <TextInput
                  testID="faculty-event-end-time"
                  label="End Time (IST 24h)"
                  placeholder="12:00"
                  value={endTime}
                  onChangeText={setEndTime}
                />
              </View>
            </HStack>
          ) : null}

          <TextInput
            testID="faculty-event-reg-url"
            label="Registration Link (optional https://)"
            placeholder="https://campus.edu/register"
            value={registrationUrl}
            onChangeText={setRegistrationUrl}
          />

          <HStack gap={8} wrap="wrap">
            <Button
              testID="faculty-event-pick-poster"
              label={poster ? 'Replace Poster' : 'Attach Poster'}
              variant="secondary"
              size="sm"
              onPress={() => void handlePickPoster()}
            />
            <Button
              testID="faculty-event-pick-attachment"
              label={`Add File (${attachments.length}/${MAX_MOBILE_EVENT_ATTACHMENTS})`}
              variant="secondary"
              size="sm"
              onPress={() => void handlePickAttachment()}
            />
          </HStack>
        </VStack>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scroll: {
    maxHeight: 420,
  },
  flex: {
    flex: 1,
  },
});
