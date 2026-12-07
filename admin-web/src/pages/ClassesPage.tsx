import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { adminApi } from "../api/endpoints";
import type { ClassSectionDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { CLASS_COLUMNS } from "../components/classColumns";
import { ClassFormDrawer } from "../components/ClassFormDrawer";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable } from "../components/DataTable";
import { Banner } from "../components/Feedback";
import { useToast } from "../components/ToastProvider";

export function ClassesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canWrite =
    isCampusWideAdmin(user) &&
    Boolean(user?.permissions.includes("classes:write"));

  const [filterDeptId, setFilterDeptId] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState<ClassSectionDto | null>(
    null,
  );
  const [departmentId, setDepartmentId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [academicBatch, setAcademicBatch] = useState("2026-2028");
  const [semesterText, setSemesterText] = useState("1");
  const [formError, setFormError] = useState<string | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ["admin", "departments"],
    queryFn: adminApi.listDepartments,
  });
  const classesQuery = useQuery({
    queryKey: ["admin", "classes", filterDeptId || "all"],
    queryFn: () => adminApi.listClasses(filterDeptId || undefined),
  });

  const departments = useMemo(
    () => departmentsQuery.data ?? [],
    [departmentsQuery.data],
  );
  const selectedDeptId =
    departmentId || (departments.length === 1 ? departments[0]!.id : "");

  const createMutation = useMutation({
    mutationFn: adminApi.createClass,
    onSuccess: (created) => {
      setDrawerOpen(false);
      setCode("");
      setName("");
      setFormError(null);
      showToast({
        tone: "success",
        title: "Class created",
        message: `${created.code} (${created.name}) was saved in ${created.departmentCode}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Request failed."),
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { readonly id: string; readonly isActive: boolean }) =>
      adminApi.updateClass(vars.id, { isActive: vars.isActive }),
    onSuccess: (updated) => {
      setConfirmToggle(null);
      showToast({
        tone: "success",
        title: "Class updated",
        message: `${updated.code} is now ${updated.isActive ? "Active" : "Inactive"}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "classes"] });
    },
    onError: (err) => {
      setConfirmToggle(null);
      showToast({
        tone: "danger",
        title: "Could not update class",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanCode = code.trim().toUpperCase();
    const semNum = Number.parseInt(semesterText, 10);
    if (!selectedDeptId || !/^[A-Z0-9-]{2,48}$/.test(cleanCode)) {
      setFormError(
        "Choose a department and enter a 2-48 char uppercase class code.",
      );
      return;
    }
    if (
      name.trim().length < 2 ||
      academicBatch.trim().length < 2 ||
      !Number.isFinite(semNum) ||
      semNum < 1 ||
      semNum > 12
    ) {
      setFormError("Provide a valid class name, batch, and semester (1-12).");
      return;
    }
    createMutation.mutate({
      departmentId: selectedDeptId,
      code: cleanCode,
      name: name.trim(),
      academicBatch: academicBatch.trim(),
      semester: semNum,
    });
  };

  return (
    <div data-testid="classes-page" className="hc-page">
      <div className="hc-page-head">
        <div>
          <h1 className="hc-title">Classes &amp; Sections</h1>
          <p className="hc-subtitle">
            {canWrite
              ? "Manage academic classes and student section cohorts."
              : "Read-only class directory for your department."}
          </p>
        </div>
        {canWrite ? (
          <button
            type="button"
            className="hc-btn hc-btn-primary"
            data-testid="class-open-create-btn"
            onClick={() => {
              setFormError(null);
              setDrawerOpen(true);
            }}
          >
            + Add Class
          </button>
        ) : null}
      </div>

      {!canWrite ? (
        <Banner
          tone="info"
          title="Managed by College Admin"
          message="Classes are managed by the College Admin"
          testId="classes-hod-note"
        />
      ) : null}
      {classesQuery.error ? (
        <Banner
          tone="danger"
          title="Failed to load classes"
          message={
            classesQuery.error instanceof Error
              ? classesQuery.error.message
              : "Error"
          }
        />
      ) : (
        <DataTable
          testId="classes-table"
          rows={classesQuery.data ?? []}
          columns={CLASS_COLUMNS}
          getRowKey={(c) => c.id}
          getSearchText={(c) =>
            `${c.code} ${c.name} ${c.departmentCode} ${c.academicBatch}`
          }
          searchPlaceholder="Search classes..."
          isLoading={classesQuery.isLoading}
          emptyTitle="No classes found"
          filterSlot={
            departments.length > 1 ? (
              <select
                aria-label="Filter by department"
                className="hc-select"
                style={{ width: 220 }}
                value={filterDeptId}
                onChange={(e) => setFilterDeptId(e.target.value)}
              >
                <option value="">All Visible Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            ) : undefined
          }
          rowActions={
            canWrite
              ? (cls) => [
                  {
                    label: cls.isActive ? "Deactivate" : "Activate",
                    danger: cls.isActive,
                    onClick: () => setConfirmToggle(cls),
                  },
                ]
              : undefined
          }
        />
      )}

      {drawerOpen && canWrite ? (
        <ClassFormDrawer
          departments={departments}
          selectedDeptId={selectedDeptId}
          setDepartmentId={setDepartmentId}
          code={code}
          setCode={setCode}
          name={name}
          setName={setName}
          academicBatch={academicBatch}
          setAcademicBatch={setAcademicBatch}
          semesterText={semesterText}
          setSemesterText={setSemesterText}
          formError={formError}
          isPending={createMutation.isPending}
          onSubmit={handleCreate}
          onClose={() => setDrawerOpen(false)}
        />
      ) : null}

      {confirmToggle ? (
        <ConfirmDialog
          title={
            confirmToggle.isActive ? "Deactivate Class?" : "Activate Class?"
          }
          message={`Are you sure you want to ${confirmToggle.isActive ? "deactivate" : "activate"} ${confirmToggle.code} (${confirmToggle.name})?`}
          confirmLabel={confirmToggle.isActive ? "Deactivate" : "Activate"}
          destructive={confirmToggle.isActive}
          isPending={toggleMutation.isPending}
          onCancel={() => setConfirmToggle(null)}
          onConfirm={() =>
            toggleMutation.mutate({
              id: confirmToggle.id,
              isActive: !confirmToggle.isActive,
            })
          }
        />
      ) : null}
    </div>
  );
}
