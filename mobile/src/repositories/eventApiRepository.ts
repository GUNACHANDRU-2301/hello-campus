import { apiRequest } from '../api/apiClient';
import { appendPickedFileToFormData } from '../api/fileTransfer';
import type {
  CreateEventRequestInput,
  EventItemModel,
  EventQueryFilters,
  EventRepository,
} from './types';

interface BackendEventsListResponse {
  readonly events: readonly EventItemModel[];
}

interface BackendSingleEventResponse {
  readonly event: EventItemModel;
}

function buildEventsQueryString(filters?: EventQueryFilters): string {
  if (!filters) return '';
  const params: string[] = [];
  if (filters.filter) params.push(`filter=${encodeURIComponent(filters.filter)}`);
  if (filters.date) params.push(`date=${encodeURIComponent(filters.date)}`);
  if (filters.category) params.push(`category=${encodeURIComponent(filters.category)}`);
  if (filters.workflowStatus) {
    params.push(`workflowStatus=${encodeURIComponent(filters.workflowStatus)}`);
  }
  if (filters.search?.trim()) params.push(`search=${encodeURIComponent(filters.search.trim())}`);
  return params.length > 0 ? `?${params.join('&')}` : '';
}

function buildFacultyEventRequestFormData(input: CreateEventRequestInput): FormData {
  const fd = new FormData();
  fd.append('title', input.title.trim());
  fd.append('description', input.description.trim());
  fd.append('category', input.category);
  fd.append('venue', input.venue.trim());
  fd.append('visibility', input.visibility);
  fd.append('isAllDay', String(Boolean(input.isAllDay)));
  fd.append('publish', 'false');
  fd.append('submitForApproval', 'true');
  fd.append('startDate', input.startDate);
  if (input.endDate) fd.append('endDate', input.endDate);
  if (!input.isAllDay) {
    if (input.startTime) fd.append('startTime', input.startTime);
    if (input.endTime) fd.append('endTime', input.endTime);
  }
  if (input.targetClassIds && input.targetClassIds.length > 0) {
    fd.append('targetClassIds', JSON.stringify(input.targetClassIds));
  }
  if (input.registrationUrl?.trim()) {
    fd.append('registrationUrl', input.registrationUrl.trim());
  }
  if (input.posterUri) {
    const clean = input.posterUri.split('?')[0]?.toLowerCase() ?? '';
    const isPng = clean.endsWith('.png') || input.posterMimeType === 'image/png';
    fd.append('poster', {
      uri: input.posterUri,
      name: input.posterName ?? (isPng ? 'event_poster.png' : 'event_poster.jpg'),
      type: input.posterMimeType ?? (isPng ? 'image/png' : 'image/jpeg'),
    } as unknown as Blob);
  }
  for (const att of input.attachments ?? []) {
    appendPickedFileToFormData(fd, 'attachments', att);
  }
  return fd;
}

/** Live Campus Events repository backed by `/api/v1/events` (authenticated downloads only). */
export const realEventRepository: EventRepository = {
  async listEvents(filters) {
    const qs = buildEventsQueryString(filters);
    const res = await apiRequest<BackendEventsListResponse>(`/api/v1/events${qs}`);
    return res.events;
  },

  async getTodayEvents(date) {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    const res = await apiRequest<BackendEventsListResponse>(`/api/v1/events/today${qs}`);
    return res.events;
  },

  async getEventById(eventId) {
    const res = await apiRequest<BackendSingleEventResponse>(
      `/api/v1/events/${encodeURIComponent(eventId)}`
    );
    return res.event;
  },

  async createEventRequest(input) {
    const formData = buildFacultyEventRequestFormData(input);
    const res = await apiRequest<BackendSingleEventResponse>('/api/v1/events', {
      method: 'POST',
      body: formData,
    });
    return res.event;
  },
};
