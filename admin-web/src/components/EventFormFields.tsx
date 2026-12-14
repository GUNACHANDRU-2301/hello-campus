import { formatBytesLabel } from "../api/announcementsEndpoints";
import type { EventAttachmentDto, EventVisibility } from "../api/eventTypes";
import {
  ACCEPTED_EVENT_ATTACHMENT_ATTR,
  ACCEPTED_POSTER_ATTR,
  MAX_EVENT_ATTACHMENTS,
  MAX_EVENT_FILE_BYTES,
} from "../api/eventsEndpoints";
import type { ClassSectionDto, DepartmentDto } from "../api/types";

export function EventVisibilityFields({
  campusAdmin,
  visibility,
  setVisibility,
  targetDeptId,
  setTargetDeptId,
  selectedClassIds,
  onToggleClassId,
  departments,
  availableClasses,
}: {
  readonly campusAdmin: boolean;
  readonly visibility: EventVisibility;
  readonly setVisibility: (next: EventVisibility) => void;
  readonly targetDeptId: string;
  readonly setTargetDeptId: (id: string) => void;
  readonly selectedClassIds: readonly string[];
  readonly onToggleClassId: (classId: string) => void;
  readonly departments: readonly DepartmentDto[];
  readonly availableClasses: readonly ClassSectionDto[];
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label style={{ fontSize: 13, fontWeight: 600 }}>
        Visibility Audience
        <select
          className="hc-select"
          data-testid="event-visibility-select"
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as EventVisibility)}
          style={{ marginTop: 4 }}
        >
          {campusAdmin ? (
            <option value="college">College-wide (All Campus Users)</option>
          ) : null}
          <option value="department">
            {campusAdmin
              ? "Department-wide (Students & Staff)"
              : "My Department"}
          </option>
          <option value="class">
            {campusAdmin
              ? "Selected Classes"
              : "Selected Classes in My Department"}
          </option>
        </select>
      </label>

      {visibility === "department" && (campusAdmin || departments.length > 1) ? (
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Target Department
          <select
            className="hc-select"
            data-testid="event-target-dept-select"
            value={targetDeptId}
            onChange={(e) => setTargetDeptId(e.target.value)}
            style={{ marginTop: 4 }}
          >
            <option value="">Select department...</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} · {d.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {visibility === "class" ? (
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
            Target Classes ({selectedClassIds.length} selected)
          </div>
          {availableClasses.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
              No active classes available in your scope.
            </div>
          ) : (
            <div
              data-testid="event-class-checkboxes"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
                gap: 6,
                maxHeight: 140,
                overflowY: "auto",
                padding: 8,
                border: "1px solid var(--hc-border)",
                borderRadius: 10,
              }}
            >
              {availableClasses.map((cls) => (
                <label
                  key={cls.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedClassIds.includes(cls.id)}
                    onChange={() => onToggleClassId(cls.id)}
                    data-testid={`event-class-chk-${cls.code}`}
                  />
                  <span>
                    {cls.code} · {cls.name}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function EventMediaUploadFields({
  existingPosterName,
  removePoster,
  onToggleRemovePoster,
  posterFile,
  onChangePoster,
  existingAttachments,
  removeAttachmentIds,
  onToggleRemoveAttachment,
  newAttachments,
  onAddAttachments,
  onRemoveNewAttachment,
  onFileError,
}: {
  readonly existingPosterName: string | null;
  readonly removePoster: boolean;
  readonly onToggleRemovePoster: () => void;
  readonly posterFile: File | null;
  readonly onChangePoster: (file: File | null) => void;
  readonly existingAttachments: readonly EventAttachmentDto[];
  readonly removeAttachmentIds: readonly string[];
  readonly onToggleRemoveAttachment: (attachmentId: string) => void;
  readonly newAttachments: readonly File[];
  readonly onAddAttachments: (files: readonly File[]) => void;
  readonly onRemoveNewAttachment: (idx: number) => void;
  readonly onFileError: (msg: string | null) => void;
}) {
  const activeExistingCount = existingAttachments.filter(
    (a) => !removeAttachmentIds.includes(a.id),
  ).length;
  const totalAttachmentCount = activeExistingCount + newAttachments.length;

  const handlePosterPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_EVENT_FILE_BYTES) {
      onFileError("Event poster exceeds the 10 MB limit.");
      return;
    }
    const lower = file.name.toLowerCase();
    if (!/\.(jpe?g|png)$/.test(lower)) {
      onFileError("Event poster must be a JPG or PNG image.");
      return;
    }
    onFileError(null);
    onChangePoster(file);
  };

  const handleAttachmentsPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;
    if (totalAttachmentCount + picked.length > MAX_EVENT_ATTACHMENTS) {
      onFileError(
        `Maximum ${MAX_EVENT_ATTACHMENTS} attachments allowed per event.`,
      );
      return;
    }
    const oversize = picked.find((f) => f.size > MAX_EVENT_FILE_BYTES);
    if (oversize) {
      onFileError(`"${oversize.name}" exceeds the 10 MB attachment limit.`);
      return;
    }
    onFileError(null);
    onAddAttachments(picked);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
          Event Poster (optional · JPG/PNG · max 10 MB)
        </div>
        <input
          type="file"
          accept={ACCEPTED_POSTER_ATTR}
          data-testid="event-poster-input"
          onChange={handlePosterPick}
          style={{ fontSize: 13 }}
        />
        {existingPosterName && !posterFile ? (
          <div
            style={{
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "6px 10px",
              borderRadius: 8,
              background: "var(--hc-surface-muted)",
              fontSize: 12,
            }}
          >
            <span style={{ textDecoration: removePoster ? "line-through" : "none" }}>
              Current poster: {existingPosterName}
            </span>
            <button
              type="button"
              className="hc-btn hc-btn-ghost"
              style={{ padding: "2px 8px", fontSize: 12 }}
              data-testid="event-toggle-remove-poster"
              onClick={onToggleRemovePoster}
            >
              {removePoster ? "Keep" : "Remove"}
            </button>
          </div>
        ) : null}
        {posterFile ? (
          <div
            data-testid="event-poster-preview"
            style={{
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "6px 10px",
              borderRadius: 8,
              background: "var(--hc-surface-muted)",
              fontSize: 12,
            }}
          >
            <span>
              {posterFile.name} ({formatBytesLabel(posterFile.size)})
            </span>
            <button
              type="button"
              className="hc-btn hc-btn-ghost"
              style={{ padding: "2px 8px", fontSize: 12 }}
              onClick={() => onChangePoster(null)}
            >
              Clear
            </button>
          </div>
        ) : null}
      </div>

      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
          Attachments ({totalAttachmentCount}/{MAX_EVENT_ATTACHMENTS} · PDF,
          DOCX, XLSX, PPTX, JPG, PNG · max 10 MB)
        </div>
        <input
          type="file"
          multiple
          accept={ACCEPTED_EVENT_ATTACHMENT_ATTR}
          data-testid="event-attachments-input"
          onChange={handleAttachmentsPick}
          style={{ fontSize: 13 }}
        />
        {existingAttachments.length > 0 || newAttachments.length > 0 ? (
          <div
            data-testid="event-attachments-preview"
            style={{
              marginTop: 6,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {existingAttachments.map((att) => {
              const marked = removeAttachmentIds.includes(att.id);
              return (
                <div
                  key={att.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "5px 10px",
                    borderRadius: 8,
                    background: "var(--hc-surface-muted)",
                    fontSize: 12,
                  }}
                >
                  <span style={{ textDecoration: marked ? "line-through" : "none" }}>
                    {att.fileName} ({att.sizeLabel})
                  </span>
                  <button
                    type="button"
                    className="hc-btn hc-btn-ghost"
                    style={{ padding: "2px 8px", fontSize: 12 }}
                    onClick={() => onToggleRemoveAttachment(att.id)}
                  >
                    {marked ? "Restore" : "Remove"}
                  </button>
                </div>
              );
            })}
            {newAttachments.map((file, idx) => (
              <div
                key={`${file.name}-${idx}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "5px 10px",
                  borderRadius: 8,
                  background: "var(--hc-surface-muted)",
                  fontSize: 12,
                }}
              >
                <span>
                  {file.name} ({formatBytesLabel(file.size)})
                </span>
                <button
                  type="button"
                  className="hc-btn hc-btn-ghost"
                  style={{ padding: "2px 8px", fontSize: 12 }}
                  data-testid={`event-remove-file-${idx}`}
                  onClick={() => onRemoveNewAttachment(idx)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
