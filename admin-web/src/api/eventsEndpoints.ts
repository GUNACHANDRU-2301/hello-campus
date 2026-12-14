import { webApiRequest } from "./apiClient";
import type {
  CreateEventWebPayload,
  EventAuditEntryDto,
  EventCategory,
  EventDto,
  EventListViewFilter,
  EventWorkflowStatus,
  PostponeEventWebPayload,
  UpdateEventWebPayload,
} from "./eventTypes";

export const MAX_EVENT_ATTACHMENTS = 5;
export const MAX_EVENT_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_POSTER_ATTR = ".jpg,.jpeg,.png,image/jpeg,image/png";
export const ACCEPTED_EVENT_ATTACHMENT_ATTR =
  ".pdf,.docx,.xlsx,.pptx,.jpg,.jpeg,.png";

export const EVENT_CATEGORIES: readonly {
  readonly value: EventCategory;
  readonly label: string;
}[] = [
  { value: "campus", label: "Campus" },
  { value: "academic", label: "Academic" },
  { value: "cultural", label: "Cultural" },
  { value: "sports", label: "Sports" },
  { value: "workshop", label: "Workshop" },
  { value: "seminar", label: "Seminar" },
  { value: "club", label: "Club" },
  { value: "placement", label: "Placement" },
];

export const IST_OFFSET_MS = 330 * 60_000;

/** Returns current YYYY-MM-DD in Asia/Kolkata. */
export function getTodayIstDateString(now = new Date()): string {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Splits an ISO UTC instant into Asia/Kolkata YYYY-MM-DD and 24-hour HH:mm. */
export function splitIsoToIstDateAnd24h(iso?: string | null): {
  readonly date: string;
  readonly hhmm: string;
} {
  if (!iso) return { date: getTodayIstDateString(), hhmm: "09:00" };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { date: getTodayIstDateString(), hhmm: "09:00" };
  }
  const ist = new Date(parsed.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  const hh = String(ist.getUTCHours()).padStart(2, "0");
  const min = String(ist.getUTCMinutes()).padStart(2, "0");
  return { date: `${y}-${m}-${d}`, hhmm: `${hh}:${min}` };
}

/** Formats an ISO instant cleanly in 12-hour Asia/Kolkata time for Admin Web displays. */
export function formatIstEventDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${parsed.toLocaleString("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })} IST`;
}

/** Extracts inclusive IST end date for an event (handling half-open midnight all-day bounds). */
export function getInclusiveIstEndDate(event: Pick<EventDto, "endsAtIso" | "isAllDay">): string {
  const endsMs = new Date(event.endsAtIso).getTime();
  if (Number.isNaN(endsMs)) return getTodayIstDateString();
  const adjustedIso = event.isAllDay
    ? new Date(endsMs - 1_000).toISOString()
    : event.endsAtIso;
  return splitIsoToIstDateAnd24h(adjustedIso).date;
}

function appendCreateFormData(payload: CreateEventWebPayload): FormData {
  const form = new FormData();
  form.append("title", payload.title.trim());
  form.append("description", payload.description.trim());
  form.append("category", payload.category);
  form.append("venue", payload.venue.trim());
  form.append("visibility", payload.visibility);
  form.append("isAllDay", String(payload.isAllDay));
  form.append("publish", String(payload.publish));
  form.append("startDate", payload.startDate);
  if (payload.endDate) form.append("endDate", payload.endDate);
  if (!payload.isAllDay) {
    if (payload.startTime) form.append("startTime", payload.startTime);
    if (payload.endTime) form.append("endTime", payload.endTime);
  }
  if (payload.organizingDepartmentId) {
    form.append("organizingDepartmentId", payload.organizingDepartmentId);
  }
  if (payload.targetDepartmentId) {
    form.append("targetDepartmentId", payload.targetDepartmentId);
  }
  if (payload.targetClassIds && payload.targetClassIds.length > 0) {
    form.append("targetClassIds", JSON.stringify(payload.targetClassIds));
  }
  if (payload.registrationUrl) {
    form.append("registrationUrl", payload.registrationUrl.trim());
  }
  if (payload.poster) {
    form.append("poster", payload.poster);
  }
  for (const file of payload.attachments ?? []) {
    form.append("attachments", file);
  }
  return form;
}

function appendUpdateFormData(payload: UpdateEventWebPayload): FormData {
  const form = new FormData();
  if (payload.title !== undefined) form.append("title", payload.title.trim());
  if (payload.description !== undefined) {
    form.append("description", payload.description.trim());
  }
  if (payload.category !== undefined) form.append("category", payload.category);
  if (payload.venue !== undefined) form.append("venue", payload.venue.trim());
  if (payload.visibility !== undefined) form.append("visibility", payload.visibility);
  if (payload.organizingDepartmentId) {
    form.append("organizingDepartmentId", payload.organizingDepartmentId);
  }
  if (payload.targetDepartmentId) {
    form.append("targetDepartmentId", payload.targetDepartmentId);
  }
  if (payload.targetClassIds !== undefined) {
    form.append("targetClassIds", JSON.stringify(payload.targetClassIds));
  }
  if (payload.startDate) form.append("startDate", payload.startDate);
  if (payload.endDate) form.append("endDate", payload.endDate);
  if (payload.isAllDay !== undefined) {
    form.append("isAllDay", String(payload.isAllDay));
    if (!payload.isAllDay) {
      if (payload.startTime) form.append("startTime", payload.startTime);
      if (payload.endTime) form.append("endTime", payload.endTime);
    }
  }
  if (payload.registrationUrl !== undefined) {
    form.append("registrationUrl", payload.registrationUrl ?? "");
  }
  if (payload.removePoster) form.append("removePoster", "true");
  if (payload.poster) form.append("poster", payload.poster);
  if (payload.removeAttachmentIds && payload.removeAttachmentIds.length > 0) {
    form.append(
      "removeAttachmentIds",
      JSON.stringify(payload.removeAttachmentIds),
    );
  }
  for (const file of payload.attachments ?? []) {
    form.append("attachments", file);
  }
  return form;
}

export const eventsWebApi = {
  list: (params?: {
    readonly filter?: EventListViewFilter;
    readonly date?: string;
    readonly category?: EventCategory;
    readonly departmentId?: string;
    readonly workflowStatus?: EventWorkflowStatus;
    readonly search?: string;
  }): Promise<readonly EventDto[]> => {
    const qs = new URLSearchParams();
    if (params?.filter) qs.set("filter", params.filter);
    if (params?.date) qs.set("date", params.date);
    if (params?.category) qs.set("category", params.category);
    if (params?.departmentId) qs.set("departmentId", params.departmentId);
    if (params?.workflowStatus) qs.set("workflowStatus", params.workflowStatus);
    if (params?.search?.trim()) qs.set("search", params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return webApiRequest<{ events: EventDto[] }>(`/api/v1/events${suffix}`).then(
      (r) => r.events,
    );
  },

  today: (date?: string): Promise<readonly EventDto[]> => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return webApiRequest<{ events: EventDto[] }>(
      `/api/v1/events/today${qs}`,
    ).then((r) => r.events);
  },

  getById: (eventId: string): Promise<EventDto> =>
    webApiRequest<{ event: EventDto }>(`/api/v1/events/${eventId}`).then(
      (r) => r.event,
    ),

  history: (eventId: string): Promise<readonly EventAuditEntryDto[]> =>
    webApiRequest<{ history: EventAuditEntryDto[] }>(
      `/api/v1/events/${eventId}/history`,
    ).then((r) => r.history),

  create: async (
    payload: CreateEventWebPayload,
    onProgress?: (pct: number) => void,
  ): Promise<EventDto> => {
    const hasFiles =
      Boolean(payload.poster) || (payload.attachments?.length ?? 0) > 0;
    if (hasFiles) onProgress?.(25);
    const body = appendCreateFormData(payload);
    if (hasFiles) onProgress?.(60);
    const res = await webApiRequest<{ event: EventDto }>("/api/v1/events", {
      method: "POST",
      body,
    });
    if (hasFiles) onProgress?.(100);
    return res.event;
  },

  update: async (
    eventId: string,
    payload: UpdateEventWebPayload,
    onProgress?: (pct: number) => void,
  ): Promise<EventDto> => {
    const hasFiles =
      Boolean(payload.poster) || (payload.attachments?.length ?? 0) > 0;
    if (hasFiles) {
      onProgress?.(25);
      const body = appendUpdateFormData(payload);
      onProgress?.(60);
      const res = await webApiRequest<{ event: EventDto }>(
        `/api/v1/events/${eventId}`,
        { method: "PATCH", body },
      );
      onProgress?.(100);
      return res.event;
    }
    const jsonPayload: Record<string, unknown> = {
      ...(payload.title !== undefined ? { title: payload.title } : {}),
      ...(payload.description !== undefined ? { description: payload.description } : {}),
      ...(payload.category !== undefined ? { category: payload.category } : {}),
      ...(payload.venue !== undefined ? { venue: payload.venue } : {}),
      ...(payload.organizingDepartmentId !== undefined
        ? { organizingDepartmentId: payload.organizingDepartmentId }
        : {}),
      ...(payload.visibility !== undefined ? { visibility: payload.visibility } : {}),
      ...(payload.targetDepartmentId !== undefined
        ? { targetDepartmentId: payload.targetDepartmentId }
        : {}),
      ...(payload.targetClassIds !== undefined
        ? { targetClassIds: payload.targetClassIds }
        : {}),
      ...(payload.startDate !== undefined ? { startDate: payload.startDate } : {}),
      ...(payload.endDate !== undefined ? { endDate: payload.endDate } : {}),
      ...(payload.isAllDay !== undefined ? { isAllDay: payload.isAllDay } : {}),
      ...(payload.startTime !== undefined ? { startTime: payload.startTime } : {}),
      ...(payload.endTime !== undefined ? { endTime: payload.endTime } : {}),
      ...(payload.registrationUrl !== undefined
        ? { registrationUrl: payload.registrationUrl }
        : {}),
      ...(payload.removePoster !== undefined ? { removePoster: payload.removePoster } : {}),
      ...(payload.removeAttachmentIds !== undefined
        ? { removeAttachmentIds: payload.removeAttachmentIds }
        : {}),
    };
    const res = await webApiRequest<{ event: EventDto }>(
      `/api/v1/events/${eventId}`,
      { method: "PATCH", body: jsonPayload },
    );
    return res.event;
  },

  approve: (eventId: string): Promise<EventDto> =>
    webApiRequest<{ event: EventDto }>(`/api/v1/events/${eventId}/approve`, {
      method: "POST",
    }).then((r) => r.event),

  reject: (eventId: string, statusReason: string): Promise<EventDto> =>
    webApiRequest<{ event: EventDto }>(`/api/v1/events/${eventId}/reject`, {
      method: "POST",
      body: { statusReason: statusReason.trim() },
    }).then((r) => r.event),

  publish: (eventId: string): Promise<EventDto> =>
    webApiRequest<{ event: EventDto }>(`/api/v1/events/${eventId}/publish`, {
      method: "POST",
    }).then((r) => r.event),

  cancel: (eventId: string, statusReason: string): Promise<EventDto> =>
    webApiRequest<{ event: EventDto }>(`/api/v1/events/${eventId}/cancel`, {
      method: "POST",
      body: { statusReason: statusReason.trim() },
    }).then((r) => r.event),

  postpone: (
    eventId: string,
    payload: PostponeEventWebPayload,
  ): Promise<EventDto> =>
    webApiRequest<{ event: EventDto }>(`/api/v1/events/${eventId}/postpone`, {
      method: "POST",
      body: {
        ...payload,
        statusReason: payload.statusReason.trim(),
      },
    }).then((r) => r.event),

  softDelete: (eventId: string): Promise<void> =>
    webApiRequest<void>(`/api/v1/events/${eventId}`, { method: "DELETE" }),

  downloadFileBlob: (downloadUrl: string): Promise<Blob> =>
    webApiRequest<Blob>(downloadUrl, { responseType: "blob" }),
};
