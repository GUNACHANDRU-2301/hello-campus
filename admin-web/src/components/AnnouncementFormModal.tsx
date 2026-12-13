import { useEffect, useState } from "react";

import type {
  AnnouncementAudience,
  AnnouncementCategory,
  AnnouncementDto,
  CreateAnnouncementWebPayload,
  UpdateAnnouncementWebPayload,
} from "../api/announcementTypes";
import type { ClassSectionDto, DepartmentDto } from "../api/types";
import {
  AnnouncementAttachmentPicker,
  AnnouncementAudienceFields,
} from "./AnnouncementAudienceAndFilesFields";
import {
  type AnnouncementEventDraft,
  AnnouncementEventFields,
} from "./AnnouncementEventFields";
import {
  buildEventDraft,
  validateAndBuildAnnouncementSubmit,
} from "./announcementFormHelpers";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";

export function AnnouncementFormModal({
  mode,
  initial,
  campusAdmin,
  hodDepartmentIds,
  departments,
  classes,
  isPending,
  apiError,
  onSubmitCreate,
  onSubmitEdit,
  onClose,
}: {
  readonly mode: "create" | "edit";
  readonly initial?: AnnouncementDto | null;
  readonly campusAdmin: boolean;
  readonly hodDepartmentIds: readonly string[];
  readonly departments: readonly DepartmentDto[];
  readonly classes: readonly ClassSectionDto[];
  readonly isPending: boolean;
  readonly apiError: string | null;
  readonly onSubmitCreate: (payload: CreateAnnouncementWebPayload) => void;
  readonly onSubmitEdit: (
    id: string,
    payload: UpdateAnnouncementWebPayload,
  ) => void;
  readonly onClose: () => void;
}) {
  const scopedDepts = campusAdmin
    ? departments
    : departments.filter((d) => hodDepartmentIds.includes(d.id));
  const scopedClasses = campusAdmin
    ? classes
    : classes.filter((c) => hodDepartmentIds.includes(c.departmentId));

  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [category, setCategory] = useState<AnnouncementCategory>(
    initial?.category ?? "academic",
  );
  const [priority, setPriority] = useState<"normal" | "important" | "urgent">(
    initial?.priority === "important" || initial?.priority === "urgent"
      ? initial.priority
      : "normal",
  );
  const [isPinned, setIsPinned] = useState(initial?.isPinned ?? false);
  const [audience, setAudience] = useState<AnnouncementAudience>(
    campusAdmin ? "all" : "department",
  );
  const [targetDeptId, setTargetDeptId] = useState(hodDepartmentIds[0] ?? "");
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [files, setFiles] = useState<readonly File[]>([]);
  const [eventDraft, setEventDraft] = useState<AnnouncementEventDraft>(() =>
    buildEventDraft(initial),
  );
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!campusAdmin && !targetDeptId && hodDepartmentIds[0]) {
      setTargetDeptId(hodDepartmentIds[0]);
    }
  }, [campusAdmin, hodDepartmentIds, targetDeptId]);

  const toggleClassId = (id: string) =>
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateAndBuildAnnouncementSubmit({
      mode,
      title,
      body,
      category,
      priority,
      isPinned,
      audience,
      targetDeptId,
      hodFallbackDeptId: hodDepartmentIds[0],
      selectedClassIds,
      files,
      eventDraft,
    });
    if (res.error !== null) {
      setLocalError(res.error);
      return;
    }
    setLocalError(null);
    if (res.editPayload && initial) {
      onSubmitEdit(initial.id, res.editPayload);
    } else if (res.createPayload) {
      onSubmitCreate(res.createPayload);
    }
  };

  const errMsg = localError ?? apiError;

  return (
    <Modal
      title={mode === "create" ? "Publish Announcement" : "Edit Announcement"}
      subtitle={campusAdmin ? "Campus, department, or class notice" : "Scoped to your department or classes"}
      variant="drawer"
      testId="announcement-form-modal"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {errMsg ? <Banner tone="danger" title="Cannot save announcement" message={errMsg} testId="ann-form-error" /> : null}

        {mode === "create" ? (
          <AnnouncementAudienceFields
            campusAdmin={campusAdmin}
            audience={audience}
            setAudience={setAudience}
            targetDeptId={targetDeptId}
            setTargetDeptId={setTargetDeptId}
            selectedClassIds={selectedClassIds}
            onToggleClassId={toggleClassId}
            departments={scopedDepts}
            availableClasses={scopedClasses}
          />
        ) : null}

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Title
          <input type="text" className="hc-input" data-testid="ann-title-input" value={title} onChange={(e) => setTitle(e.target.value)} style={{ marginTop: 4 }} />
        </label>

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Message
          <textarea className="hc-input" rows={4} data-testid="ann-body-input" value={body} onChange={(e) => setBody(e.target.value)} style={{ marginTop: 4, resize: "vertical" }} />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Category
            <select className="hc-select" data-testid="ann-category-select" value={category} onChange={(e) => setCategory(e.target.value as AnnouncementCategory)} style={{ marginTop: 4 }}>
              <option value="academic">Academic</option>
              <option value="exam">Exam</option>
              <option value="campus">Campus</option>
              <option value="urgent">Urgent</option>
            </select>
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Priority
            <select className="hc-select" data-testid="ann-priority-select" value={priority} onChange={(e) => setPriority(e.target.value as "normal" | "important" | "urgent")} style={{ marginTop: 4 }}>
              <option value="normal">Normal</option>
              <option value="important">Important</option>
              <option value="urgent">Urgent</option>
            </select>
          </label>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
          <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} data-testid="ann-pinned-checkbox" />
          Pin announcement to top
        </label>

        {mode === "create" ? (
          <AnnouncementAttachmentPicker files={files} onAddFiles={setFiles} onRemoveFile={(idx) => setFiles((prev) => prev.filter((_, i) => i !== idx))} onFileError={setLocalError} />
        ) : null}

        <AnnouncementEventFields draft={eventDraft} onChange={(patch) => setEventDraft((prev) => ({ ...prev, ...patch }))} />

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="hc-btn hc-btn-secondary" disabled={isPending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="hc-btn hc-btn-primary" data-testid="ann-submit-btn" disabled={isPending}>
            {isPending ? "Saving..." : mode === "create" ? "Publish Announcement" : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
