import { Paperclip, Pencil, Trash2 } from "lucide-react";

import type {
  AnnouncementAttachmentDto,
  AnnouncementDto,
} from "../api/announcementTypes";
import { formatDateTime12h } from "../api/timeFormat";
import type { ClassSectionDto, DepartmentDto } from "../api/types";
import { StatusPill } from "./Feedback";

function resolveAudienceLabel(
  ann: AnnouncementDto,
  deptMap: ReadonlyMap<string, DepartmentDto>,
  classMap: ReadonlyMap<string, ClassSectionDto>,
): string {
  if (ann.audience === "all") return "Campus-wide";
  if (ann.audience === "department") {
    const dept = ann.targetDepartmentId
      ? deptMap.get(ann.targetDepartmentId)
      : null;
    return dept ? `Dept · ${dept.code}` : "Department";
  }
  const classIds =
    ann.targetClassIds && ann.targetClassIds.length > 0
      ? ann.targetClassIds
      : ann.targetClassId
        ? [ann.targetClassId]
        : [];
  const codes = classIds.map((id) => classMap.get(id)?.code ?? "Class");
  return codes.length > 0 ? `Class · ${codes.join(", ")}` : "Class";
}

export function AnnouncementCardList({
  announcements,
  departments,
  classes,
  downloadingFileId,
  onDownloadAttachment,
  onEdit,
  onDelete,
}: {
  readonly announcements: readonly AnnouncementDto[];
  readonly departments: readonly DepartmentDto[];
  readonly classes: readonly ClassSectionDto[];
  readonly downloadingFileId: string | null;
  readonly onDownloadAttachment: (att: AnnouncementAttachmentDto) => void;
  readonly onEdit: (ann: AnnouncementDto) => void;
  readonly onDelete: (ann: AnnouncementDto) => void;
}) {
  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const classMap = new Map(classes.map((c) => [c.id, c]));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {announcements.map((ann) => {
        const attachments = ann.attachments ?? [];
        const priorityTone =
          ann.priority === "urgent"
            ? "danger"
            : ann.priority === "important" || ann.priority === "high"
              ? "warning"
              : "neutral";

        return (
          <article
            key={ann.id}
            className="hc-card"
            data-testid={`announcement-card-${ann.id}`}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {ann.isPinned ? <StatusPill label="Pinned" tone="info" /> : null}
                <StatusPill label={ann.category.toUpperCase()} tone="neutral" />
                {ann.priority !== "normal" ? (
                  <StatusPill
                    label={ann.priority.toUpperCase()}
                    tone={priorityTone}
                  />
                ) : null}
                <StatusPill
                  label={resolveAudienceLabel(ann, deptMap, classMap)}
                  tone="success"
                />
                {ann.isEdited ? <StatusPill label="Edited" tone="neutral" /> : null}
              </div>

              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="hc-btn hc-btn-ghost"
                  style={{ padding: "5px 10px", fontSize: 12 }}
                  data-testid={`ann-edit-${ann.id}`}
                  onClick={() => onEdit(ann)}
                >
                  <Pencil size={13} /> Edit
                </button>
                <button
                  type="button"
                  className="hc-btn hc-btn-danger"
                  style={{ padding: "5px 10px", fontSize: 12 }}
                  data-testid={`ann-delete-${ann.id}`}
                  onClick={() => onDelete(ann)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>

            <div>
              <h3 style={{ margin: "0 0 4px 0", fontSize: 16 }}>{ann.title}</h3>
              <p
                style={{
                  margin: 0,
                  fontSize: 14,
                  color: "var(--hc-text-secondary)",
                  whiteSpace: "pre-wrap",
                }}
              >
                {ann.body}
              </p>
            </div>

            {ann.eventTitle || ann.eventStartIso || ann.venue || ann.registrationUrl ? (
              <div
                style={{
                  padding: "8px 12px",
                  borderRadius: 10,
                  background: "var(--hc-surface-muted)",
                  fontSize: 13,
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                {ann.eventTitle ? <strong>{ann.eventTitle}</strong> : null}
                {ann.eventStartIso ? (
                  <span>Starts: {formatDateTime12h(ann.eventStartIso)}</span>
                ) : null}
                {ann.eventEndIso ? (
                  <span>Ends: {formatDateTime12h(ann.eventEndIso)}</span>
                ) : null}
                {ann.venue ? <span>Venue: {ann.venue}</span> : null}
                {ann.registrationUrl ? (
                  <a
                    href={ann.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--hc-accent-text)", fontWeight: 600 }}
                  >
                    Registration Link
                  </a>
                ) : null}
                {ann.registrationDeadlineIso ? (
                  <span>
                    RSVP by: {formatDateTime12h(ann.registrationDeadlineIso)}
                  </span>
                ) : null}
              </div>
            ) : null}

            {attachments.length > 0 ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {attachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    className="hc-btn hc-btn-secondary"
                    style={{ padding: "6px 10px", fontSize: 12 }}
                    data-testid={`ann-download-${att.fileId}`}
                    disabled={downloadingFileId === att.fileId}
                    onClick={() => onDownloadAttachment(att)}
                  >
                    <Paperclip size={13} />
                    <span>
                      {att.fileName} ({att.sizeLabel})
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
              By {ann.authorName} · Published{" "}
              {formatDateTime12h(ann.publishedAtIso)}
              {ann.editedAtIso
                ? ` · Edited ${formatDateTime12h(ann.editedAtIso)}`
                : ""}
            </div>
          </article>
        );
      })}
    </div>
  );
}
