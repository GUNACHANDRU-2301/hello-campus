import type { DepartmentDto } from "../api/types";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";

export function ClassFormDrawer({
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
  return (
    <Modal
      variant="drawer"
      title="Add Class Section"
      testId="class-drawer"
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="hc-form">
        {formError ? (
          <Banner
            tone="danger"
            title="Unable to create class"
            message={formError}
            testId="class-feedback"
          />
        ) : null}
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
            className="hc-input"
            value={academicBatch}
            onChange={(e) => setAcademicBatch(e.target.value)}
          />
        </label>
        <label className="hc-field">
          <span>Semester</span>
          <input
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
          data-testid="class-create-btn"
          className="hc-btn hc-btn-primary"
          disabled={isPending}
        >
          {isPending ? "Saving..." : "Create Class"}
        </button>
      </form>
    </Modal>
  );
}
