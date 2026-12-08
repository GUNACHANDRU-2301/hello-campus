import type { ClassSectionDto } from "../api/types";
import { StatusPill } from "./Feedback";

export function TimetableHeaderCard({
  canEdit,
  classes,
  selectedClassId,
  onClassChange,
  academicTerm,
  onTermChange,
  distinctTerms,
  hasConfig,
  draftVersion,
  publishedVersion,
  dirty,
  canSaveDraft,
  savingDraft,
  onSaveDraft,
  canPublish,
  publishing,
  onPublish,
  showConfig,
  onToggleConfig,
  showAudit,
  onToggleAudit,
}: {
  readonly canEdit: boolean;
  readonly classes: readonly ClassSectionDto[];
  readonly selectedClassId: string;
  readonly onClassChange: (id: string) => void;
  readonly academicTerm: string;
  readonly onTermChange: (term: string) => void;
  readonly distinctTerms: readonly string[];
  readonly hasConfig: boolean;
  readonly draftVersion: number | null;
  readonly publishedVersion: number | null;
  readonly dirty: boolean;
  readonly canSaveDraft: boolean;
  readonly savingDraft: boolean;
  readonly onSaveDraft: () => void;
  readonly canPublish: boolean;
  readonly publishing: boolean;
  readonly onPublish: () => void;
  readonly showConfig: boolean;
  readonly onToggleConfig: () => void;
  readonly showAudit: boolean;
  readonly onToggleAudit: () => void;
}) {
  const selectedClass = classes.find((c) => c.id === selectedClassId);

  return (
    <div className="hc-card hc-form">
      <div className="hc-page-head">
        <div>
          <h1 style={{ margin: 0, fontSize: 18 }}>
            {canEdit
              ? "HOD Timetable Builder"
              : "Timetable Builder (Read-Only)"}{" "}
            {selectedClass ? `· ${selectedClass.code}` : ""}
          </h1>
          <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
            {canEdit
              ? "Select class and term, configure period times, build spans & faculty, save draft, and publish."
              : "Inspect class schedules, drafts, and audit history across departments."}
          </div>
        </div>
        <div className="hc-row">
          {canEdit ? (
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="toggle-config-btn"
              onClick={onToggleConfig}
            >
              {showConfig ? "Hide Config" : "Edit TimetableConfig"}
            </button>
          ) : null}
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="toggle-audit-btn"
            onClick={onToggleAudit}
          >
            {showAudit ? "Hide Audit" : "Audit History"}
          </button>
        </div>
      </div>

      <div className="hc-grid-2">
        <label className="hc-field">
          <span>Class Section</span>
          <select
            className="hc-select"
            data-testid="tt-class-select"
            value={selectedClassId}
            onChange={(e) => onClassChange(e.target.value)}
          >
            {classes.length === 0 ? (
              <option value="">No scoped classes available</option>
            ) : null}
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name} ({c.departmentCode})
              </option>
            ))}
          </select>
        </label>
        <label className="hc-field">
          <span>Academic Term</span>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="hc-input"
              data-testid="tt-term-input"
              value={academicTerm}
              placeholder="2026-EVEN"
              onChange={(e) => onTermChange(e.target.value)}
            />
            {distinctTerms.length > 0 ? (
              <select
                className="hc-select"
                aria-label="Existing terms"
                data-testid="tt-term-select"
                value={distinctTerms.includes(academicTerm) ? academicTerm : ""}
                onChange={(e) => {
                  if (e.target.value) onTermChange(e.target.value);
                }}
              >
                <option value="">Pick saved term...</option>
                {distinctTerms.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </label>
      </div>

      <div
        className="hc-page-head"
        style={{ paddingTop: 12, borderTop: "1px solid var(--hc-border)" }}
      >
        <div className="hc-row">
          <StatusPill
            label={hasConfig ? "Config Saved" : "Config Not Saved Yet"}
            tone={hasConfig ? "success" : "warning"}
          />
          {draftVersion !== null ? (
            <StatusPill label={`Draft v${draftVersion}`} tone="info" />
          ) : null}
          {publishedVersion !== null ? (
            <StatusPill
              label={`Published v${publishedVersion}`}
              tone="success"
            />
          ) : null}
          {dirty ? (
            <StatusPill label="Unsaved Grid Edits" tone="warning" />
          ) : null}
        </div>
        {canEdit ? (
          <div className="hc-row">
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="save-draft-btn"
              disabled={!canSaveDraft || savingDraft}
              onClick={onSaveDraft}
            >
              {savingDraft ? "Saving Draft..." : "Save Draft"}
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-primary"
              data-testid="publish-timetable-btn"
              disabled={!canPublish || publishing}
              onClick={onPublish}
            >
              {publishing ? "Publishing..." : "Publish Timetable"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
