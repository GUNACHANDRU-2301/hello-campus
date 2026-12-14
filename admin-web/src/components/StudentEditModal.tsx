import { useState } from "react";

import type {
  ClassSectionDto,
  DepartmentDto,
  ProvisionedUserDto,
} from "../api/types";
import { Banner, StatusPill } from "./Feedback";
import { Modal } from "./Modal";

export function StudentEditModal({
  studentUser,
  departments,
  classes,
  isPending,
  errorMessage,
  onSubmit,
  onClose,
}: {
  readonly studentUser: ProvisionedUserDto;
  readonly departments: readonly DepartmentDto[];
  readonly classes: readonly ClassSectionDto[];
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onSubmit: (payload: {
    readonly fullName: string;
    readonly rollNumber: string;
  }) => void;
  readonly onClose: () => void;
}) {
  const [fullName, setFullName] = useState(studentUser.fullName);
  const [rollNumber, setRollNumber] = useState(
    studentUser.student?.rollNumber ?? "",
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const dept = departments.find(
    (d) => d.id === studentUser.student?.departmentId,
  );
  const cls = classes.find((c) => c.id === studentUser.student?.classId);
  const shownError = validationError ?? errorMessage;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const trimmedName = fullName.trim();
    const trimmedRoll = rollNumber.trim().toUpperCase();
    if (trimmedName.length < 2 || trimmedName.length > 160) {
      setValidationError("Student name must be 2 to 160 characters.");
      return;
    }
    if (trimmedRoll.length < 2 || trimmedRoll.length > 48) {
      setValidationError("Register number must be 2 to 48 characters.");
      return;
    }
    onSubmit({ fullName: trimmedName, rollNumber: trimmedRoll });
  };

  return (
    <Modal
      title="Edit Student Details"
      testId="student-edit-modal"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="hc-form">
        <div
          className="hc-card"
          style={{ padding: 12, display: "grid", gap: 6, fontSize: 13 }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span style={{ color: "var(--hc-text-secondary)" }}>
              Account Email: <strong>{studentUser.email}</strong>
            </span>
            <StatusPill
              label={studentUser.isActive ? "Active" : "Deactivated"}
              tone={studentUser.isActive ? "success" : "danger"}
            />
          </div>
          <div style={{ color: "var(--hc-text-secondary)" }}>
            Department:{" "}
            <strong data-testid="student-edit-readonly-dept">
              {dept ? `${dept.code} — ${dept.name}` : "Assigned Department"}
            </strong>
          </div>
          <div style={{ color: "var(--hc-text-secondary)" }}>
            Class:{" "}
            <strong data-testid="student-edit-readonly-class">
              {cls ? `${cls.code} — ${cls.name}` : "Assigned Class"}
            </strong>
          </div>
          <div style={{ color: "var(--hc-text-secondary)" }}>
            Batch:{" "}
            <strong data-testid="student-edit-readonly-batch">
              {cls?.academicBatch ?? "—"}
            </strong>{" "}
            · Semester:{" "}
            <strong data-testid="student-edit-readonly-semester">
              {cls ? `Semester ${cls.semester}` : "—"}
            </strong>
          </div>
        </div>

        {shownError ? (
          <Banner
            tone="danger"
            title="Could not update student details"
            message={shownError}
            testId="student-edit-error"
          />
        ) : null}

        <label className="hc-field">
          <span>Student Name</span>
          <input
            data-testid="student-edit-name-input"
            className="hc-input"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Ananya Rao"
          />
        </label>

        <label className="hc-field">
          <span>Register Number</span>
          <input
            data-testid="student-edit-roll-input"
            className="hc-input"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
            placeholder="e.g. 25MCA01"
          />
        </label>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="student-edit-cancel-btn"
            disabled={isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="hc-btn hc-btn-primary"
            data-testid="student-edit-save-btn"
            disabled={isPending}
          >
            {isPending ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
