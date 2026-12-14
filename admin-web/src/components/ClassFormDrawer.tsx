import type { ClassSectionDto, DepartmentDto } from "../api/types";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";

export function ClassFormDrawer({
  editingClass = null,
  departments,
  selectedDeptId,
  setDepartmentId,
  code,
  setCode,
  name,
  setName,
  academicBatch,
  setAcademicBatch,
  semesterText,
  setSemesterText,
  formError,
  isPending,
  onSubmit,
  onClose,
}: {
  readonly editingClass?: ClassSectionDto | null;
  readonly departments: readonly DepartmentDto[];
  readonly selectedDeptId: string;
  readonly setDepartmentId: (v: string) => void;
  readonly code: string;
  readonly setCode: (v: string) => void;
  readonly name: string;
  readonly setName: (v: string) => void;
  readonly academicBatch: string;
  readonly setAcademicBatch: (v: string) => void;
  readonly semesterText: string;
  readonly setSemesterText: (v: string) => void;
  readonly formError: string | null;
  readonly isPending: boolean;
  readonly onSubmit: (e: React.FormEvent) => void;
  readonly onClose: () => void;
}) {
  const isEdit = Boolean(editingClass);

  return (
    <Modal
      variant="drawer"
      title={isEdit ? "Edit Class Section" : "Add Class Section"}
      testId="class-drawer"
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="hc-form">
        {formError ? (
          <Banner
            tone="danger"
            title={isEdit ? "Unable to update class" : "Unable to create class"}
            message={formError}
            testId="class-feedback"
          />
        ) : null}

        {isEdit && editingClass ? (
          <div className="hc-card" style={{ padding: 12 }}>
            <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
              Department: <strong>{editingClass.departmentCode}</strong> · Status:{" "}
              <strong>{editingClass.isActive ? "Active" : "Inactive"}</strong>
            </div>
            <div style={{ fontSize: 12, color: "var(--hc-text-secondary)", marginTop: 4 }}>
              Immutable Class ID: <code>{editingClass.id}</code>
            </div>
          </div>
        ) : (
          <label className="hc-field">
            <span>Department</span>
            <select
              data-testid="class-dept-select"
              className="hc-select"
              value={selectedDeptId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="hc-field">
          <span>Class Code</span>
          <input
            data-testid="class-code-input"
            className="hc-input"
            placeholder="e.g. CSE-A"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <label className="hc-field">
          <span>Class Name</span>
          <input
            data-testid="class-name-input"
            className="hc-input"
            placeholder="e.g. II CSE Section A"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="hc-field">
          <span>Batch</span>
          <input
            data-testid="class-batch-input"
            className="hc-input"
            value={academicBatch}
            onChange={(e) => setAcademicBatch(e.target.value)}
          />
        </label>
        <label className="hc-field">
          <span>Semester</span>
          <input
            data-testid="class-semester-input"
            className="hc-input"
            type="number"
            min={1}
            max={12}
            value={semesterText}
            onChange={(e) => setSemesterText(e.target.value)}
          />
        </label>
        <button
          type="submit"
          data-testid={isEdit ? "class-save-btn" : "class-create-btn"}
          className="hc-btn hc-btn-primary"
          disabled={isPending}
        >
          {isPending ? "Saving..." : isEdit ? "Save Changes" : "Create Class"}
        </button>
      </form>
    </Modal>
  );
}
