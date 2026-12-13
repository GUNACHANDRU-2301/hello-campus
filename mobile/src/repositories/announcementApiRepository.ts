import { apiRequest } from '../api/apiClient';
import { appendPickedFileToFormData } from '../api/fileTransfer';
import { getApiBaseUrl } from '../config/apiConfig';
import type { SelectOption } from '../components';
import type {
  AnnouncementImageItem,
  AnnouncementItemModel,
  AnnouncementListFilters,
  AnnouncementRepository,
  CreateAnnouncementInput,
  NotificationItemModel,
  UpdateAnnouncementInput,
} from './types';

interface BackendAnnouncementListResponse {
  readonly announcements: readonly AnnouncementItemModel[];
}

interface BackendSingleAnnouncementResponse {
  readonly announcement: AnnouncementItemModel;
}

interface BackendNotificationsResponse {
  readonly notifications: readonly NotificationItemModel[];
  readonly unreadCount: number;
  readonly nextCursor: string | null;
}

interface BackendMyTimetableResponse {
  readonly facultySlots?: readonly {
    readonly classId: string;
    readonly classCode: string;
    readonly className: string;
    readonly departmentCode: string;
    readonly slotType: string;
  }[];
}

function resolveImageUrl(url: string): string {
  const baseUrl = getApiBaseUrl();
  return url.startsWith('/') && baseUrl ? `${baseUrl}${url}` : url;
}

function normalizeAnnouncement(item: AnnouncementItemModel): AnnouncementItemModel {
  const hasImages = Boolean(item.images && item.images.length > 0);
  const hasAtts = Boolean(item.attachments && item.attachments.length > 0);
  if (!hasImages && !hasAtts) return item;
  return {
    ...item,
    ...(hasImages
      ? { images: item.images!.map((img) => ({ ...img, url: resolveImageUrl(img.url) })) }
      : {}),
    ...(hasAtts
      ? {
          attachments: item.attachments!.map((att) => ({
            ...att,
            downloadUrl: resolveImageUrl(att.downloadUrl),
          })),
        }
      : {}),
  };
}

function inferImageFileMeta(
  img: AnnouncementImageItem,
  index: number
): { readonly name: string; readonly type: string } {
  const cleanPath = img.url.split('?')[0]?.toLowerCase() ?? '';
  if (cleanPath.endsWith('.png')) {
    return { name: `announcement_${index + 1}.png`, type: 'image/png' };
  }
  if (cleanPath.endsWith('.webp')) {
    return { name: `announcement_${index + 1}.webp`, type: 'image/webp' };
  }
  return { name: `announcement_${index + 1}.jpg`, type: 'image/jpeg' };
}

function buildQueryString(filters?: AnnouncementListFilters): string {
  if (!filters) return '';
  const params: string[] = [];
  if (filters.category) params.push(`category=${encodeURIComponent(filters.category)}`);
  if (filters.priority) params.push(`priority=${encodeURIComponent(filters.priority)}`);
  if (filters.unreadOnly !== undefined) params.push(`unreadOnly=${String(filters.unreadOnly)}`);
  if (filters.pinnedOnly !== undefined) params.push(`pinnedOnly=${String(filters.pinnedOnly)}`);
  if (filters.search?.trim()) params.push(`search=${encodeURIComponent(filters.search.trim())}`);
  return params.length > 0 ? `?${params.join('&')}` : '';
}

function buildCreateFormData(input: CreateAnnouncementInput): FormData {
  const fd = new FormData();
  fd.append('title', input.title);
  fd.append('body', input.body);
  fd.append('audience', input.audience);
  fd.append('priority', input.priority);
  fd.append('category', input.category ?? 'academic');
  fd.append('isPinned', String(Boolean(input.isPinned)));
  if (input.targetClassId) fd.append('targetClassId', input.targetClassId);
  if (input.targetDepartmentId) fd.append('targetDepartmentId', input.targetDepartmentId);
  if (input.eventTitle) fd.append('eventTitle', input.eventTitle);
  if (input.registrationUrl) fd.append('registrationUrl', input.registrationUrl);
  if (input.registrationDeadlineIso)
    fd.append('registrationDeadlineIso', input.registrationDeadlineIso);
  if (input.eventStartIso) fd.append('eventStartIso', input.eventStartIso);
  if (input.eventEndIso) fd.append('eventEndIso', input.eventEndIso);
  if (input.venue) fd.append('venue', input.venue);

  const images = input.images ?? [];
  const altTexts = images.map((img) => img.altText?.trim() ?? '');
  if (altTexts.some((t) => t.length > 0)) {
    fd.append('imageAltTexts', JSON.stringify(altTexts));
  }
  images.forEach((img, idx) => {
    const meta = inferImageFileMeta(img, idx);
    fd.append('images', { uri: img.url, name: meta.name, type: meta.type } as unknown as Blob);
  });
  for (const att of input.attachments ?? []) {
    appendPickedFileToFormData(fd, 'attachments', att);
  }
  return fd;
}

/** Fetches faculty's distinct assigned published classes for Scoped Announcement authoring. */
export async function fetchFacultyClassOptions(): Promise<readonly SelectOption<string>[]> {
  try {
    const res = await apiRequest<BackendMyTimetableResponse>('/api/v1/timetables/me');
    const unique = new Map<string, SelectOption<string>>();
    for (const slot of res.facultySlots ?? []) {
      if (!slot.classId || unique.has(slot.classId)) continue;
      unique.set(slot.classId, {
        label: `${slot.classCode} · ${slot.className} (${slot.departmentCode})`,
        value: slot.classId,
      });
    }
    return [...unique.values()];
  } catch {
    return [];
  }
}

/** Live Announcements & Notifications repository backed by Phase B5 endpoints. */
export const realAnnouncementRepository: AnnouncementRepository = {
  async listAnnouncements(filters): Promise<readonly AnnouncementItemModel[]> {
    const query = buildQueryString(filters);
    const res = await apiRequest<BackendAnnouncementListResponse>(`/api/v1/announcements${query}`);
    return (res.announcements ?? []).map(normalizeAnnouncement);
  },

  async getAnnouncement(announcementId: string): Promise<AnnouncementItemModel> {
    const res = await apiRequest<BackendSingleAnnouncementResponse>(
      `/api/v1/announcements/${encodeURIComponent(announcementId)}`
    );
    return normalizeAnnouncement(res.announcement);
  },

  async markAsRead(announcementId: string): Promise<void> {
    await apiRequest(`/api/v1/announcements/${encodeURIComponent(announcementId)}/read`, {
      method: 'POST',
    });
  },

  async createAnnouncement(input: CreateAnnouncementInput): Promise<AnnouncementItemModel> {
    if (
      (input.images && input.images.length > 0) ||
      (input.attachments && input.attachments.length > 0)
    ) {
      const formData = buildCreateFormData(input);
      const res = await apiRequest<BackendSingleAnnouncementResponse>('/api/v1/announcements', {
        method: 'POST',
        body: formData,
      });
      return normalizeAnnouncement(res.announcement);
    }

    const res = await apiRequest<BackendSingleAnnouncementResponse>('/api/v1/announcements', {
      method: 'POST',
      body: {
        title: input.title,
        body: input.body,
        audience: input.audience,
        priority: input.priority,
        category: input.category ?? 'academic',
        isPinned: Boolean(input.isPinned),
        ...(input.targetClassId ? { targetClassId: input.targetClassId } : {}),
        ...(input.targetDepartmentId ? { targetDepartmentId: input.targetDepartmentId } : {}),
        ...(input.eventTitle ? { eventTitle: input.eventTitle } : {}),
        ...(input.registrationUrl ? { registrationUrl: input.registrationUrl } : {}),
        ...(input.registrationDeadlineIso
          ? { registrationDeadlineIso: input.registrationDeadlineIso }
          : {}),
        ...(input.eventStartIso ? { eventStartIso: input.eventStartIso } : {}),
        ...(input.eventEndIso ? { eventEndIso: input.eventEndIso } : {}),
        ...(input.venue ? { venue: input.venue } : {}),
      },
    });
    return normalizeAnnouncement(res.announcement);
  },

  async updateAnnouncement(
    announcementId: string,
    input: UpdateAnnouncementInput
  ): Promise<AnnouncementItemModel> {
    const res = await apiRequest<BackendSingleAnnouncementResponse>(
      `/api/v1/announcements/${encodeURIComponent(announcementId)}`,
      { method: 'PATCH', body: input }
    );
    return normalizeAnnouncement(res.announcement);
  },

  async deleteAnnouncement(announcementId: string): Promise<void> {
    await apiRequest(`/api/v1/announcements/${encodeURIComponent(announcementId)}`, {
      method: 'DELETE',
    });
  },

  listClassOptions: fetchFacultyClassOptions,

  async listNotifications(): Promise<readonly NotificationItemModel[]> {
    const res = await apiRequest<BackendNotificationsResponse>('/api/v1/notifications?limit=50');
    return res.notifications ?? [];
  },

  async markNotificationAsRead(notificationId: string): Promise<void> {
    await apiRequest(`/api/v1/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST',
    });
  },

  async markAllNotificationsRead(): Promise<void> {
    await apiRequest('/api/v1/notifications/read-all', { method: 'POST' });
  },
};
