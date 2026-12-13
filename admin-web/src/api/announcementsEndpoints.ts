import { webApiRequest } from "./apiClient";
import type {
  AnnouncementDto,
  CreateAnnouncementWebPayload,
  UpdateAnnouncementWebPayload,
} from "./announcementTypes";

export const MAX_WEB_ATTACHMENTS = 5;
export const MAX_WEB_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_ATTACHMENT_ATTR =
  ".pdf,.docx,.xlsx,.pptx,.jpg,.jpeg,.png";

export function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

export function combineDateAnd24hTimeToIso(
  dateStr: string,
  hhmm24: string,
): string | undefined {
  const cleanDate = dateStr.trim();
  if (!cleanDate) return undefined;
  const parsed = new Date(`${cleanDate}T${hhmm24}:00`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

export function splitIsoToLocalDateAnd24h(iso?: string): {
  readonly date: string;
  readonly hhmm: string;
} {
  if (!iso) return { date: "", hhmm: "09:00" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", hhmm: "09:00" };
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return { date: `${yyyy}-${mm}-${dd}`, hhmm: `${hh}:${min}` };
}

export const announcementsWebApi = {
  list: (search?: string): Promise<readonly AnnouncementDto[]> => {
    const qs = search?.trim()
      ? `?search=${encodeURIComponent(search.trim())}`
      : "";
    return webApiRequest<{ announcements: AnnouncementDto[] }>(
      `/api/v1/announcements${qs}`,
    ).then((r) => r.announcements);
  },

  create: (payload: CreateAnnouncementWebPayload): Promise<AnnouncementDto> => {
    const form = new FormData();
    form.append("title", payload.title.trim());
    form.append("body", payload.body.trim());
    form.append("category", payload.category);
    form.append("priority", payload.priority);
    form.append("audience", payload.audience);
    form.append("isPinned", String(payload.isPinned));
    if (payload.targetDepartmentId) {
      form.append("targetDepartmentId", payload.targetDepartmentId);
    }
    if (payload.targetClassIds && payload.targetClassIds.length === 1) {
      form.append("targetClassId", payload.targetClassIds[0]!);
    }
    if (payload.targetClassIds && payload.targetClassIds.length > 0) {
      form.append("targetClassIds", JSON.stringify(payload.targetClassIds));
    }
    if (payload.eventTitle) form.append("eventTitle", payload.eventTitle);
    if (payload.registrationUrl) {
      form.append("registrationUrl", payload.registrationUrl);
    }
    if (payload.registrationDeadlineIso) {
      form.append("registrationDeadlineIso", payload.registrationDeadlineIso);
    }
    if (payload.eventStartIso) {
      form.append("eventStartIso", payload.eventStartIso);
    }
    if (payload.eventEndIso) form.append("eventEndIso", payload.eventEndIso);
    if (payload.venue) form.append("venue", payload.venue);
    for (const file of payload.attachments ?? []) {
      form.append("attachments", file);
    }

    return webApiRequest<{ announcement: AnnouncementDto }>(
      "/api/v1/announcements",
      { method: "POST", body: form },
    ).then((r) => r.announcement);
  },

  update: (
    announcementId: string,
    payload: UpdateAnnouncementWebPayload,
  ): Promise<AnnouncementDto> =>
    webApiRequest<{ announcement: AnnouncementDto }>(
      `/api/v1/announcements/${announcementId}`,
      { method: "PATCH", body: payload },
    ).then((r) => r.announcement),

  softDelete: (announcementId: string): Promise<void> =>
    webApiRequest<void>(`/api/v1/announcements/${announcementId}`, {
      method: "DELETE",
    }),

  downloadAttachmentBlob: (downloadUrl: string): Promise<Blob> =>
    webApiRequest<Blob>(downloadUrl, { responseType: "blob" }),
};
