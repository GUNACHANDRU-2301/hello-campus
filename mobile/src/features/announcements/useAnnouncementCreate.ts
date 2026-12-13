import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { type SelectOption, useToast } from '../../components';
import { BackendNotConnectedError } from '../../repositories/authRepository';
import { defaultAnnouncementRepository } from '../../repositories/campusRepositories';
import type {
  AnnouncementAudience,
  AnnouncementCategory,
  AnnouncementImageItem,
  AnnouncementItemModel,
  AnnouncementRepository,
  NotificationItemModel,
  UserRole,
} from '../../repositories/types';
import { MAX_ANNOUNCEMENT_IMAGES, pickAndCompressAnnouncementImages } from '../shared/imagePicker';
import {
  type AnnouncementCreateErrors,
  combineDateAndTimeIso,
  validateAnnouncementCreateDraft,
} from './announcementHelpers';
import { useAnnouncementAttachmentsState } from './useAnnouncementAttachmentsState';

export interface LoadedAnnouncementsCache {
  readonly announcements: readonly AnnouncementItemModel[];
  readonly notifications: readonly NotificationItemModel[];
}

export type CreatePriority = 'normal' | 'important' | 'urgent';

/** Coordinates Faculty/Staff announcement creation with media, event details, and strict HTTPS validation. */
export function useAnnouncementCreate(
  repository: AnnouncementRepository = defaultAnnouncementRepository,
  queryKey: readonly unknown[],
  role: UserRole = 'faculty'
) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>(
    role === 'admin' ? 'all' : 'class'
  );
  const [targetClassId, setTargetClassId] = useState('');
  const [priority, setPriority] = useState<CreatePriority>('normal');
  const [category, setCategory] = useState<AnnouncementCategory>('academic');
  const [images, setImages] = useState<readonly AnnouncementImageItem[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const attState = useAnnouncementAttachmentsState();
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [hasRegistrationDeadline, setHasRegistrationDeadline] = useState(false);
  const [registrationDeadline, setRegistrationDeadline] = useState(
    () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  );
  const [hasEventSchedule, setHasEventSchedule] = useState(false);
  const [eventDate, setEventDate] = useState(() => new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
  const [eventStartTime, setEventStartTime] = useState('10:00');
  const [eventEndTime, setEventEndTime] = useState('12:00');
  const [venue, setVenue] = useState('');

  const [formErrors, setFormErrors] = useState<AnnouncementCreateErrors>({});
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  const hasClassOptionsFetcher = Boolean(repository.listClassOptions);
  const classOptionsQuery = useQuery<readonly SelectOption<string>[]>({
    queryKey: ['announcement-class-options'],
    enabled: hasClassOptionsFetcher && role !== 'student',
    queryFn: () =>
      repository.listClassOptions ? repository.listClassOptions() : Promise.resolve([]),
  });
  const classOptions = classOptionsQuery.data ?? [];
  const effectiveTargetClassId = targetClassId || classOptions[0]?.value || '';

  const mutation = useMutation({
    mutationFn: async () => {
      if (!repository.createAnnouncement) {
        throw new BackendNotConnectedError();
      }
      const trimmedUrl = registrationUrl.trim();
      const trimmedVenue = venue.trim();
      const normalizedImages = images.map((img) => ({
        url: img.url,
        width: img.width,
        height: img.height,
        ...(img.altText?.trim() ? { altText: img.altText.trim() } : {}),
      }));
      const startIso = hasEventSchedule
        ? (combineDateAndTimeIso(eventDate, eventStartTime) ?? undefined)
        : undefined;
      const endIso = hasEventSchedule
        ? (combineDateAndTimeIso(eventDate, eventEndTime) ?? undefined)
        : undefined;

      return repository.createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        audience,
        ...(audience === 'class' && effectiveTargetClassId
          ? { targetClassId: effectiveTargetClassId }
          : {}),
        priority,
        category: priority === 'urgent' ? 'urgent' : category,
        ...(normalizedImages.length > 0 ? { images: normalizedImages } : {}),
        ...(attState.attachments.length > 0 ? { attachments: attState.attachments } : {}),
        ...(trimmedUrl ? { registrationUrl: trimmedUrl } : {}),
        ...(trimmedUrl && hasRegistrationDeadline
          ? { registrationDeadlineIso: registrationDeadline.toISOString() }
          : {}),
        ...(startIso ? { eventStartIso: startIso } : {}),
        ...(endIso ? { eventEndIso: endIso } : {}),
        ...(trimmedVenue ? { venue: trimmedVenue } : {}),
      });
    },
    onSuccess: (created) => {
      isSubmittingRef.current = false;
      queryClient.setQueryData<LoadedAnnouncementsCache>(queryKey, (prev) => ({
        announcements: [created, ...(prev?.announcements ?? [])],
        notifications: prev?.notifications ?? [],
      }));
      setTitle('');
      setBody('');
      setAudience(role === 'admin' ? 'all' : 'class');
      setPriority('normal');
      setImages([]);
      setImageError(null);
      attState.resetAttachments();
      setRegistrationUrl('');
      setHasRegistrationDeadline(false);
      setHasEventSchedule(false);
      setVenue('');
      setCreateError(null);
      const msg = `Published "${created.title}".`;
      setCreateSuccess(msg);
      showToast({ tone: 'success', message: msg });
    },
    onError: (err) => {
      isSubmittingRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Server not connected. Could not publish announcement.';
      setCreateError(msg);
      setCreateSuccess(null);
      showToast({ tone: 'danger', message: msg });
    },
  });

  const pickImages = async () => {
    setImageError(null);
    const remaining = MAX_ANNOUNCEMENT_IMAGES - images.length;
    const res = await pickAndCompressAnnouncementImages(remaining);
    if (res.images.length > 0) {
      setImages((prev) => [...prev, ...res.images].slice(0, MAX_ANNOUNCEMENT_IMAGES));
    }
    if (res.error) {
      setImageError(res.error);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
    setImageError(null);
  };

  const updateImageAltText = (index: number, altText: string) =>
    setImages((prev) => prev.map((img, idx) => (idx === index ? { ...img, altText } : img)));

  const submitCreate = () => {
    if (isSubmittingRef.current || mutation.isPending) return;
    const errors = validateAnnouncementCreateDraft({
      title,
      body,
      audience,
      hasClassOptionsFetcher,
      effectiveTargetClassId,
      registrationUrl,
      hasEventSchedule,
      eventDate,
      eventStartTime,
      eventEndTime,
    });
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;
    isSubmittingRef.current = true;
    setCreateError(null);
    setCreateSuccess(null);
    mutation.mutate();
  };

  const clearFieldError = (field: keyof AnnouncementCreateErrors) => {
    if (formErrors[field]) setFormErrors((p) => ({ ...p, [field]: undefined }));
  };

  return {
    title,
    setTitle: (val: string) => {
      setTitle(val);
      clearFieldError('title');
    },
    body,
    setBody: (val: string) => {
      setBody(val);
      clearFieldError('body');
    },
    audience,
    setAudience,
    targetClassId: effectiveTargetClassId,
    setTargetClassId: (val: string) => {
      setTargetClassId(val);
      clearFieldError('targetClassId');
    },
    classOptions,
    hasClassOptionsFetcher,
    priority,
    setPriority,
    category,
    setCategory,
    images,
    imageError,
    pickImages,
    removeImage,
    updateImageAltText,
    attachments: attState.attachments,
    attachmentError: attState.attachmentError,
    pickAttachment: attState.pickAttachment,
    removeAttachment: attState.removeAttachment,
    registrationUrl,
    setRegistrationUrl: (val: string) => {
      setRegistrationUrl(val);
      clearFieldError('registrationUrl');
    },
    hasRegistrationDeadline,
    setHasRegistrationDeadline,
    registrationDeadline,
    setRegistrationDeadline,
    hasEventSchedule,
    setHasEventSchedule,
    eventDate,
    setEventDate,
    eventStartTime,
    setEventStartTime: (val: string) => {
      setEventStartTime(val);
      clearFieldError('eventTime');
    },
    eventEndTime,
    setEventEndTime: (val: string) => {
      setEventEndTime(val);
      clearFieldError('eventTime');
    },
    venue,
    setVenue,
    formErrors,
    submitCreate,
    isCreating: mutation.isPending,
    createError,
    createSuccess,
  };
}
