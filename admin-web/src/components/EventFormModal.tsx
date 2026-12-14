import { useEffect, useState } from "react";

import type {
  CreateEventWebPayload,
  EventCategory,
  EventDto,
  EventVisibility,
  UpdateEventWebPayload,
} from "../api/eventTypes";
import {
  EVENT_CATEGORIES,
  getInclusiveIstEndDate,
  getTodayIstDateString,
  splitIsoToIstDateAnd24h,
} from "../api/eventsEndpoints";
import type { ClassSectionDto, DepartmentDto } from "../api/types";
import {
  EventMediaUploadFields,
  EventVisibilityFields,
} from "./EventFormFields";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";
import { TimePicker12h } from "./TimePicker12h";

function isHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === "https:";
  } catch {
    return false;
  }
}

export function EventFormModal({
  mode,
  initial,
  campusAdmin,
  hodDepartmentIds,
  departments,
  classes,
  isPending,
  uploadProgress,
  apiError,
  onSubmitCreate,
  onSubmitEdit,
  onClose,
}: {
  readonly mode: "create" | "edit";
  readonly initial?: EventDto | null;
  readonly campusAdmin: boolean;
  readonly hodDepartmentIds: readonly string[];
  readonly departments: readonly DepartmentDto[];
  readonly classes: readonly ClassSectionDto[];
  readonly isPending: boolean;
  readonly uploadProgress: number | null;
  readonly apiError: string | null;
  readonly onSubmitCreate: (payload: CreateEventWebPayload) => void;
  readonly onSubmitEdit: (id: string, payload: UpdateEventWebPayload) => void;
  readonly onClose: () => void;
}) {
  const scopedDepts = campusAdmin
    ? departments
    : departments.filter((d) => hodDepartmentIds.includes(d.id));
  const scopedClasses = campusAdmin
    ? classes
    : classes.filter((c) => hodDepartmentIds.includes(c.departmentId));

  const initStart = initial
    ? splitIsoToIstDateAnd24h(initial.startsAtIso)
    : { date: getTodayIstDateString(), hhmm: "10:00" };
  const initEnd = initial
    ? {
        date: getInclusiveIstEndDate(initial),
        hhmm: initial.isAllDay
          ? "17:00"
          : splitIsoToIstDateAnd24h(initial.endsAtIso).hhmm,
      }
    : { date: getTodayIstDateString(), hhmm: "12:00" };

  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [category, setCategory] = useState<EventCategory>(
    initial?.category ?? "campus",
  );
  const [venue, setVenue] = useState(initial?.venue ?? "");
  const [organizingDeptId, setOrganizingDeptId] = useState(
    initial?.organizingDepartmentId ??
      (!campusAdmin ? (hodDepartmentIds[0] ?? "") : ""),
  );
  const [visibility, setVisibility] = useState<EventVisibility>(
    initial?.visibility ?? (campusAdmin ? "college" : "department"),
  );
  const [targetDeptId, setTargetDeptId] = useState(
    initial?.targetDepartmentId ?? hodDepartmentIds[0] ?? "",
  );
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([
    ...(initial?.targetClassIds ?? []),
  ]);
  const [isAllDay, setIsAllDay] = useState(initial?.isAllDay ?? false);
  const [startDate, setStartDate] = useState(initStart.date);
  const [endDate, setEndDate] = useState(initEnd.date);
  const [startTime, setStartTime] = useState(initStart.hhmm);
  const [endTime, setEndTime] = useState(initEnd.hhmm);
  const [registrationUrl, setRegistrationUrl] = useState(
    initial?.registrationUrl ?? "",
  );
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [removePoster, setRemovePoster] = useState(false);
  const [newAttachments, setNewAttachments] = useState<readonly File[]>([]);
  const [removeAttachmentIds, setRemoveAttachmentIds] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!campusAdmin && !targetDeptId && hodDepartmentIds[0]) {
      setTargetDeptId(hodDepartmentIds[0]);
    }
  }, [campusAdmin, hodDepartmentIds, targetDeptId]);

  const submitAction = (publishNow: boolean) => {
    if (isPending) return;
    if (title.trim().length < 2 || title.trim().length > 180) {
      setLocalError("Event title must be between 2 and 180 characters.");
      return;
    }
    if (!description.trim() || description.trim().length > 6000) {
      setLocalError("Event description is required (up to 6000 characters).");
      return;
    }
    if (venue.trim().length < 2 || venue.trim().length > 160) {
      setLocalError("Venue must be between 2 and 160 characters.");
      return;
    }
    if (!startDate) {
      setLocalError("Start date is required.");
      return;
    }
    const effectiveEndDate = endDate || startDate;
    if (effectiveEndDate < startDate) {
      setLocalError("End date must be on or after the start date.");
      return;
    }
    if (!isAllDay && effectiveEndDate === startDate && endTime <= startTime) {
      setLocalError("End time must be after start time.");
      return;
    }
    if (registrationUrl.trim() && !isHttpsUrl(registrationUrl.trim())) {
      setLocalError("Registration URL must start with https://.");
      return;
    }
    const resolvedDept =
      visibility === "department"
        ? targetDeptId || hodDepartmentIds[0] || ""
        : "";
    if (visibility === "department" && !resolvedDept) {
      setLocalError("Select a target department.");
      return;
    }
    if (visibility === "class" && selectedClassIds.length === 0) {
      setLocalError("Select at least one target class.");
      return;
    }

    setLocalError(null);
    if (mode === "edit" && initial) {
      onSubmitEdit(initial.id, {
        title: title.trim(),
        description: description.trim(),
        category,
        venue: venue.trim(),
        organizingDepartmentId: organizingDeptId || null,
        visibility,
        targetDepartmentId: visibility === "department" ? resolvedDept : null,
        targetClassIds: visibility === "class" ? selectedClassIds : [],
        startDate,
        endDate: effectiveEndDate,
        isAllDay,
        ...(isAllDay ? {} : { startTime, endTime }),
        registrationUrl: registrationUrl.trim() || null,
        removePoster,
        poster: posterFile,
        removeAttachmentIds,
        attachments: newAttachments,
      });
      return;
    }

    onSubmitCreate({
      title: title.trim(),
      description: description.trim(),
      category,
      venue: venue.trim(),
      organizingDepartmentId: organizingDeptId || null,
      visibility,
      targetDepartmentId: visibility === "department" ? resolvedDept : null,
      targetClassIds: visibility === "class" ? selectedClassIds : [],
      startDate,
      endDate: effectiveEndDate,
      isAllDay,
      ...(isAllDay ? {} : { startTime, endTime }),
      registrationUrl: registrationUrl.trim() || null,
      publish: publishNow,
      poster: posterFile,
      attachments: newAttachments,
    });
  };

  const errMsg = localError ?? apiError;

  return (
    <Modal
      title={mode === "create" ? "Create Campus Event" : "Edit Campus Event"}
      subtitle="All event schedules use Asia/Kolkata (IST) with 12-hour display"
      variant="drawer"
      testId="event-form-modal"
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitAction(mode === "create");
        }}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        {errMsg ? (
          <Banner
            tone="danger"
            title="Cannot save event"
            message={errMsg}
            testId="event-form-error"
          />
        ) : null}

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Event Title *
          <input
            type="text"
            className="hc-input"
            data-testid="event-title-input"
            placeholder="e.g., Annual Tech Symposium"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Category
            <select
              className="hc-select"
              data-testid="event-category-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as EventCategory)}
              style={{ marginTop: 4 }}
            >
              {EVENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Organizing Department
            <select
              className="hc-select"
              data-testid="event-org-dept-select"
              value={organizingDeptId}
              onChange={(e) => setOrganizingDeptId(e.target.value)}
              style={{ marginTop: 4 }}
            >
              {campusAdmin ? <option value="">Campus / General</option> : null}
              {scopedDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} · {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Venue *
          <input
            type="text"
            className="hc-input"
            data-testid="event-venue-input"
            placeholder="e.g., Main Auditorium"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Description *
          <textarea
            className="hc-input"
            rows={4}
            data-testid="event-description-input"
            placeholder="Describe schedule, speakers, eligibility, or notes..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{ marginTop: 4, resize: "vertical" }}
          />
        </label>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <input
            type="checkbox"
            checked={isAllDay}
            data-testid="event-allday-checkbox"
            onChange={(e) => setIsAllDay(e.target.checked)}
          />
          All-day event (spans full IST day bounds)
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Start Date (IST) *
            <input
              type="date"
              className="hc-input"
              data-testid="event-start-date-input"
              value={startDate}
              onChange={(e) => {
                const next = e.target.value;
                setStartDate(next);
                if (!endDate || endDate < next) setEndDate(next);
              }}
              style={{ marginTop: 4 }}
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            End Date (Multi-day if different)
            <input
              type="date"
              className="hc-input"
              data-testid="event-end-date-input"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ marginTop: 4 }}
            />
          </label>
        </div>

        {!isAllDay ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Start Time (IST)
              </div>
              <TimePicker12h
                label="Event start time"
                testId="event-start-time"
                value={startTime}
                onChange={setStartTime}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                End Time (IST)
              </div>
              <TimePicker12h
                label="Event end time"
                testId="event-end-time"
                value={endTime}
                onChange={setEndTime}
              />
            </div>
          </div>
        ) : null}

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Registration URL (optional https://)
          <input
            type="url"
            className="hc-input"
            data-testid="event-reg-url-input"
            placeholder="https://events.campus.edu/register"
            value={registrationUrl}
            onChange={(e) => setRegistrationUrl(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>

        <EventVisibilityFields
          campusAdmin={campusAdmin}
          visibility={visibility}
          setVisibility={setVisibility}
          targetDeptId={targetDeptId}
          setTargetDeptId={setTargetDeptId}
          selectedClassIds={selectedClassIds}
          onToggleClassId={(id) =>
            setSelectedClassIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          departments={scopedDepts}
          availableClasses={scopedClasses}
        />

        <EventMediaUploadFields
          existingPosterName={initial?.poster?.fileName ?? null}
          removePoster={removePoster}
          onToggleRemovePoster={() => setRemovePoster((v) => !v)}
          posterFile={posterFile}
          onChangePoster={(f) => {
            setPosterFile(f);
            if (f) setRemovePoster(false);
          }}
          existingAttachments={initial?.attachments ?? []}
          removeAttachmentIds={removeAttachmentIds}
          onToggleRemoveAttachment={(id) =>
            setRemoveAttachmentIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          newAttachments={newAttachments}
          onAddAttachments={(picked) =>
            setNewAttachments((prev) => [...prev, ...picked])
          }
          onRemoveNewAttachment={(idx) =>
            setNewAttachments((prev) => prev.filter((_, i) => i !== idx))
          }
          onFileError={setLocalError}
        />

        {uploadProgress !== null ? (
          <div
            data-testid="event-upload-progress"
            style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}
          >
            Uploading event files: {uploadProgress}%
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            flexWrap: "wrap",
            gap: 8,
            paddingTop: 6,
          }}
        >
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            disabled={isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          {mode === "create" ? (
            <>
              <button
                type="button"
                className="hc-btn hc-btn-secondary"
                data-testid="event-save-draft-btn"
                disabled={isPending}
                onClick={() => submitAction(false)}
              >
                {isPending ? "Saving..." : "Save Draft"}
              </button>
              <button
                type="submit"
                className="hc-btn hc-btn-primary"
                data-testid="event-publish-submit-btn"
                disabled={isPending}
              >
                {isPending ? "Publishing..." : "Publish Event"}
              </button>
            </>
          ) : (
            <button
              type="submit"
              className="hc-btn hc-btn-primary"
              data-testid="event-save-changes-btn"
              disabled={isPending}
            >
              {isPending ? "Saving..." : "Save Changes"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
