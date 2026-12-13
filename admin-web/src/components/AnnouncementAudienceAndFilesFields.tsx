import type { AnnouncementAudience } from "../api/announcementTypes";
import {
  ACCEPTED_ATTACHMENT_ATTR,
  MAX_WEB_ATTACHMENT_BYTES,
  MAX_WEB_ATTACHMENTS,
  formatBytesLabel,
} from "../api/announcementsEndpoints";
import type { ClassSectionDto, DepartmentDto } from "../api/types";

export function AnnouncementAudienceFields({
  campusAdmin,
  audience,
  setAudience,
  targetDeptId,
  setTargetDeptId,
  selectedClassIds,
  onToggleClassId,
  departments,
  availableClasses,
}: {
  readonly campusAdmin: boolean;
  readonly audience: AnnouncementAudience;
  readonly setAudience: (next: AnnouncementAudience) => void;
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
        Audience
        <select
          className="hc-select"
          data-testid="ann-audience-select"
          value={audience}
          onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
          style={{ marginTop: 4 }}
        >
          {campusAdmin ? (
            <option value="all">Campus-wide (All Students &amp; Staff)</option>
          ) : null}
          <option value="department">
            {campusAdmin
              ? "Department (All Classes in Department)"
              : "My Department (All Classes)"}
          </option>
          <option value="class">
            {campusAdmin
              ? "Selected Classes"
              : "Selected Classes in My Department"}
          </option>
        </select>
      </label>

      {audience === "department" && (campusAdmin || departments.length > 1) ? (
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Target Department
          <select
            className="hc-select"
            data-testid="ann-dept-select"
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

      {audience === "class" ? (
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
              data-testid="ann-class-checkboxes"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
                gap: 6,
                maxHeight: 150,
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
                    data-testid={`ann-class-chk-${cls.code}`}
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

export function AnnouncementAttachmentPicker({
  files,
  onAddFiles,
  onRemoveFile,
  onFileError,
}: {
  readonly files: readonly File[];
  readonly onAddFiles: (next: readonly File[]) => void;
  readonly onRemoveFile: (idx: number) => void;
  readonly onFileError: (msg: string | null) => void;
}) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;

    if (files.length + picked.length > MAX_WEB_ATTACHMENTS) {
      onFileError(
        `Maximum ${MAX_WEB_ATTACHMENTS} attachments allowed per announcement.`,
      );
      return;
    }
    const tooBig = picked.find((f) => f.size > MAX_WEB_ATTACHMENT_BYTES);
    if (tooBig) {
      onFileError(
        `"${tooBig.name}" exceeds the 10 MB per-file attachment limit.`,
      );
      return;
    }
    onFileError(null);
    onAddFiles([...files, ...picked]);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <label style={{ fontSize: 13, fontWeight: 600 }}>
        File Attachments (up to {MAX_WEB_ATTACHMENTS}, max 10 MB each · PDF,
        DOCX, XLSX, PPTX, JPG, PNG)
        <input
          type="file"
          multiple
          accept={ACCEPTED_ATTACHMENT_ATTR}
          data-testid="ann-attachments-input"
          onChange={handleFileChange}
          className="hc-input"
          style={{ marginTop: 4 }}
        />
      </label>

      {files.length > 0 ? (
        <ul
          data-testid="ann-attachments-preview"
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${file.size}-${idx}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                padding: "6px 10px",
                borderRadius: 8,
                border: "1px solid var(--hc-border)",
                background: "var(--hc-surface-muted)",
                fontSize: 13,
              }}
            >
              <span>
                <strong>{file.name}</strong> ({formatBytesLabel(file.size)})
              </span>
              <button
                type="button"
                className="hc-btn hc-btn-ghost"
                style={{ padding: "2px 8px", fontSize: 12 }}
                data-testid={`ann-remove-file-${idx}`}
                onClick={() => onRemoveFile(idx)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
