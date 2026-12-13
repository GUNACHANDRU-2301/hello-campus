import type {
  AnnouncementAudience,
  AnnouncementCategory,
  AnnouncementDto,
  AnnouncementPriority,
  CreateAnnouncementWebPayload,
  UpdateAnnouncementWebPayload,
} from "../api/announcementTypes";
import {
  combineDateAnd24hTimeToIso,
  splitIsoToLocalDateAnd24h,
} from "../api/announcementsEndpoints";
import type { AnnouncementEventDraft } from "./AnnouncementEventFields";

export const EMPTY_EVENT_DRAFT: AnnouncementEventDraft = {
  eventTitle: "",
  registrationUrl: "",
  regDeadlineDate: "",
  regDeadlineTime: "17:00",
  eventDate: "",
  eventStartTime: "09:00",
  eventEndTime: "11:00",
  venue: "",
};

export function buildEventDraft(
  initial?: AnnouncementDto | null,
): AnnouncementEventDraft {
  if (!initial) return EMPTY_EVENT_DRAFT;
  const reg = splitIsoToLocalDateAnd24h(initial.registrationDeadlineIso);
  const start = splitIsoToLocalDateAnd24h(initial.eventStartIso);
  const end = splitIsoToLocalDateAnd24h(initial.eventEndIso);
  return {
    eventTitle: initial.eventTitle ?? "",
    registrationUrl: initial.registrationUrl ?? "",
    regDeadlineDate: reg.date,
    regDeadlineTime: initial.registrationDeadlineIso ? reg.hhmm : "17:00",
    eventDate: start.date,
    eventStartTime: initial.eventStartIso ? start.hhmm : "09:00",
    eventEndTime: initial.eventEndIso ? end.hhmm : "11:00",
    venue: initial.venue ?? "",
  };
}

export function validateAndBuildAnnouncementSubmit(input: {
  readonly mode: "create" | "edit";
  readonly title: string;
  readonly body: string;
  readonly category: AnnouncementCategory;
  readonly priority: "normal" | "important" | "urgent";
  readonly isPinned: boolean;
  readonly audience: AnnouncementAudience;
  readonly targetDeptId: string;
  readonly hodFallbackDeptId?: string;
  readonly selectedClassIds: readonly string[];
  readonly files: readonly File[];
  readonly eventDraft: AnnouncementEventDraft;
}):
  | { readonly error: string }
  | {
      readonly error: null;
      readonly editPayload?: UpdateAnnouncementWebPayload;
      readonly createPayload?: CreateAnnouncementWebPayload;
    } {
  if (input.title.trim().length < 3 || input.body.trim().length < 5) {
    return {
      error: "Enter a title (min 3 chars) and message (min 5 chars).",
    };
  }
  const cleanUrl = input.eventDraft.registrationUrl.trim();
  if (cleanUrl && !cleanUrl.startsWith("https://")) {
    return { error: "Registration link must begin with https://" };
  }
  const eventStartIso = combineDateAnd24hTimeToIso(
    input.eventDraft.eventDate,
    input.eventDraft.eventStartTime,
  );
  const eventEndIso = combineDateAnd24hTimeToIso(
    input.eventDraft.eventDate,
    input.eventDraft.eventEndTime,
  );
  if (
    eventStartIso &&
    eventEndIso &&
    new Date(eventEndIso).getTime() <= new Date(eventStartIso).getTime()
  ) {
    return { error: "Event end time must be later than start time." };
  }
  const regDeadlineIso = cleanUrl
    ? combineDateAnd24hTimeToIso(
        input.eventDraft.regDeadlineDate,
        input.eventDraft.regDeadlineTime,
      )
    : undefined;

  if (input.mode === "edit") {
    return {
      error: null,
      editPayload: {
        title: input.title.trim(),
        body: input.body.trim(),
        category: input.category,
        priority: input.priority as AnnouncementPriority,
        isPinned: input.isPinned,
        eventTitle: input.eventDraft.eventTitle.trim() || null,
        registrationUrl: cleanUrl || null,
        registrationDeadlineIso: regDeadlineIso ?? null,
        eventStartIso: eventStartIso ?? null,
        eventEndIso: eventEndIso ?? null,
        venue: input.eventDraft.venue.trim() || null,
      },
    };
  }

  const resolvedDeptId = input.targetDeptId || input.hodFallbackDeptId;
  if (input.audience === "department" && !resolvedDeptId) {
    return { error: "Select a target department." };
  }
  if (input.audience === "class" && input.selectedClassIds.length === 0) {
    return { error: "Select at least one target class." };
  }

  return {
    error: null,
    createPayload: {
      title: input.title.trim(),
      body: input.body.trim(),
      category: input.category,
      priority: input.priority,
      audience: input.audience,
      ...(input.audience === "department"
        ? { targetDepartmentId: resolvedDeptId }
        : {}),
      ...(input.audience === "class"
        ? { targetClassIds: input.selectedClassIds }
        : {}),
      isPinned: input.isPinned,
      ...(input.eventDraft.eventTitle.trim()
        ? { eventTitle: input.eventDraft.eventTitle.trim() }
        : {}),
      ...(cleanUrl ? { registrationUrl: cleanUrl } : {}),
      ...(regDeadlineIso ? { registrationDeadlineIso: regDeadlineIso } : {}),
      ...(eventStartIso ? { eventStartIso } : {}),
      ...(eventEndIso ? { eventEndIso } : {}),
      ...(input.eventDraft.venue.trim()
        ? { venue: input.eventDraft.venue.trim() }
        : {}),
      attachments: input.files,
    },
  };
}
