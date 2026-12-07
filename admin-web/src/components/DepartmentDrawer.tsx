import type { DepartmentDto } from "../api/types";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";

export function DepartmentDrawer({
  editingDept,
  code,
  setCode,
  name,
  setName,
  formError,
  isPending,
  onSubmit,
  onClose,
}: {
  readonly editingDept: DepartmentDto | null;
  readonly code: string;
  readonly setCode: (v: string) => void;
  readonly name: string;
  readonly setName: (v: string) => void;
  readonly formError: string | null;
  readonly isPending: boolean;
  readonly onSubmit: (e: React.FormEvent) => void;
  readonly onClose: () => void;
}) {
  return (
    <Modal
      variant="drawer"
      title={editingDept ? `Rename ${editingDept.code}` : "Add Department"}
      testId="department-drawer"
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="hc-form">
        {formError ? (
          <Banner
            tone="danger"
            title="Unable to save department"
            message={formError}
            testId="dept-feedback"
          />
        ) : null}
        {!editingDept ? (
          <label className="hc-field">
            <span>Code</span>
            <input
              data-testid="dept-code-input"
              className="hc-input"
              placeholder="e.g. CSE"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={isPending}
            />
          </label>
        ) : null}
        <label className="hc-field">
          <span>Department Name</span>
          <input
            data-testid="dept-name-input"
            className="hc-input"
            placeholder="e.g. Computer Science & Engineering"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isPending}
          />
        </label>
        <button
          type="submit"
          data-testid="dept-create-btn"
          className="hc-btn hc-btn-primary"
          disabled={isPending}
        >
          {isPending
            ? "Saving..."
            : editingDept
              ? "Save Name"
              : "Create Department"}
        </button>
      </form>
    </Modal>
  );
}
