import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { adminApi } from "../api/endpoints";
import type { ClassDependencyBreakdownDto, ClassSectionDto } from "../api/types";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";

const DEPENDENCY_LABELS: readonly {
  readonly key: keyof ClassDependencyBreakdownDto;
  readonly label: string;
}[] = [
  { key: "students", label: "Student enrollments" },
  { key: "timetables", label: "Timetables" },
  { key: "timetableConfigs", label: "Timetable schedules" },
  { key: "slots", label: "Timetable slots" },
  { key: "facultyLinks", label: "Faculty allocations" },
  { key: "substitutions", label: "Substitute faculty records" },
  { key: "attendanceSessions", label: "Attendance sessions" },
  { key: "attendanceRecords", label: "Attendance records" },
  { key: "assignments", label: "Assignments" },
  { key: "assignmentSubmissions", label: "Submissions" },
  { key: "materials", label: "Study materials" },
  { key: "announcements", label: "Announcements" },
  { key: "announcementTargets", label: "Targeted notices" },
  { key: "eventTargets", label: "Campus events" },
  { key: "notifications", label: "Notifications" },
  { key: "auditRecords", label: "Historical academic audits" },
];

export function ClassSafeDeleteModal({
  target,
  isDeleting,
  isDeactivating,
  deleteError,
  onConfirmDelete,
  onDeactivateInstead,
  onCancel,
}: {
  readonly target: ClassSectionDto;
  readonly isDeleting: boolean;
  readonly isDeactivating: boolean;
  readonly deleteError: string | null;
  readonly onConfirmDelete: () => void;
  readonly onDeactivateInstead: () => void;
  readonly onCancel: () => void;
}) {
  const [confirmCode, setConfirmCode] = useState("");
  const depsQuery = useQuery({
    queryKey: ["admin", "classes", target.id, "dependencies"],
    queryFn: () => adminApi.getClassDependencies(target.id),
  });

  const deps = depsQuery.data;
  const nonZeroItems = deps
    ? DEPENDENCY_LABELS.filter((item) => deps.breakdown[item.key] > 0)
    : [];
  const canDelete = Boolean(deps?.canDelete);
  const codeMatches = confirmCode.trim() === target.code;

  return (
    <Modal title="Delete Class Permanently?" testId="confirm-dialog" onClose={onCancel}>
      <div style={{ display: "grid", gap: 12 }}>
        <div className="hc-card" style={{ padding: 12 }}>
          <div style={{ fontWeight: 600 }}>
            {target.name} ({target.code})
          </div>
          <div style={{ fontSize: 13, color: "var(--hc-text-secondary)", marginTop: 4 }}>
            Department: {target.departmentCode} · Batch: {target.academicBatch} · Sem{" "}
            {target.semester} · {target.isActive ? "Active" : "Inactive"}
          </div>
        </div>

        {depsQuery.isLoading ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--hc-text-secondary)" }}>
            Checking dependent academic and student records...
          </p>
        ) : null}

        {depsQuery.error ? (
          <Banner
            tone="danger"
            title="Could not inspect class dependencies"
            message={
              depsQuery.error instanceof Error
                ? depsQuery.error.message
                : "Dependency check failed."
            }
          />
        ) : null}

        {deps && !canDelete ? (
          <Banner
            tone="warning"
            title="Deletion blocked by dependent records"
            message={
              deps.summaryMessage ??
              "This class has existing records and cannot be deleted permanently. Deactivate it instead."
            }
            testId="class-delete-blocked-banner"
          />
        ) : null}

        {nonZeroItems.length > 0 ? (
          <ul
            data-testid="class-delete-dependencies"
            style={{
              margin: 0,
              paddingLeft: 18,
              fontSize: 13,
              color: "var(--hc-text-secondary)",
            }}
          >
            {nonZeroItems.map((item) => (
              <li key={item.key}>
                {item.label}: <strong>{deps!.breakdown[item.key]}</strong>
              </li>
            ))}
          </ul>
        ) : null}

        {deps && canDelete ? (
          <div style={{ display: "grid", gap: 8 }}>
            <p style={{ margin: 0, fontSize: 13, color: "var(--hc-text-secondary)" }}>
              No dependent records exist. Type exact class code <strong>{target.code}</strong> to
              permanently delete this class.
            </p>
            <input
              data-testid="class-delete-code-input"
              className="hc-input"
              aria-label="Confirm class code"
              placeholder={target.code}
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value)}
            />
          </div>
        ) : null}

        {deleteError ? (
          <Banner
            tone="danger"
            title="Cannot complete action"
            message={deleteError}
            testId="confirm-dialog-error"
          />
        ) : null}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="confirm-dialog-cancel"
            disabled={isDeleting || isDeactivating}
            onClick={onCancel}
          >
            Cancel
          </button>
          {target.isActive ? (
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="class-delete-deactivate-btn"
              disabled={isDeleting || isDeactivating}
              onClick={onDeactivateInstead}
            >
              {isDeactivating ? "Deactivating..." : "Deactivate Class"}
            </button>
          ) : null}
          <button
            type="button"
            className="hc-btn hc-btn-danger"
            data-testid="confirm-dialog-confirm"
            disabled={isDeleting || isDeactivating || !canDelete || !codeMatches}
            onClick={onConfirmDelete}
          >
            {isDeleting ? "Deleting..." : "Delete Permanently"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
