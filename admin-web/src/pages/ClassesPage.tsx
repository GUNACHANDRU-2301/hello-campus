import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { adminApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { CLASS_COLUMNS } from "../components/classColumns";
import { ClassFormDrawer } from "../components/ClassFormDrawer";
import { ClassSafeDeleteModal } from "../components/ClassSafeDeleteModal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable } from "../components/DataTable";
import { Banner } from "../components/Feedback";
import { useClassActions } from "../hooks/useClassActions";

export function ClassesPage() {
  const { user } = useAuth();
  const canWrite =
    isCampusWideAdmin(user) &&
    Boolean(user?.permissions.includes("classes:write"));

  const [filterDeptId, setFilterDeptId] = useState("");
  const act = useClassActions();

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
    act.departmentId || (departments.length === 1 ? departments[0]!.id : "");

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    act.setFormError(null);
    const cleanCode = act.code.trim().toUpperCase();
    const semNum = Number.parseInt(act.semesterText, 10);
    if (!/^[A-Z0-9-]{2,48}$/.test(cleanCode)) {
      act.setFormError(
        "Enter a valid 2-48 char uppercase class code (letters, numbers, hyphens).",
      );
      return;
    }
    if (!act.editingClass && !selectedDeptId) {
      act.setFormError("Choose a department.");
      return;
    }
    if (
      act.name.trim().length < 2 ||
      act.academicBatch.trim().length < 2 ||
      !Number.isFinite(semNum) ||
      semNum < 1 ||
      semNum > 12
    ) {
      act.setFormError(
        "Provide a valid class name, batch, and semester (1-12).",
      );
      return;
    }
    if (act.editingClass) {
      act.editMutation.mutate({
        id: act.editingClass.id,
        code: cleanCode,
        name: act.name.trim(),
        academicBatch: act.academicBatch.trim(),
        semester: semNum,
      });
      return;
    }
    act.createMutation.mutate({
      departmentId: selectedDeptId,
      code: cleanCode,
      name: act.name.trim(),
      academicBatch: act.academicBatch.trim(),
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
            onClick={act.openCreateDrawer}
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
                    label: "Edit",
                    onClick: () => act.openEditDrawer(cls),
                  },
                  {
                    label: cls.isActive ? "Deactivate" : "Activate",
                    danger: cls.isActive,
                    onClick: () => act.setConfirmToggle(cls),
                  },
                  {
                    label: "Delete",
                    danger: true,
                    onClick: () => {
                      act.setDeleteError(null);
                      act.setConfirmDeleteClass(cls);
                    },
                  },
                ]
              : undefined
          }
        />
      )}

      {act.drawerOpen && canWrite ? (
        <ClassFormDrawer
          editingClass={act.editingClass}
          departments={departments}
          selectedDeptId={selectedDeptId}
          setDepartmentId={act.setDepartmentId}
          code={act.code}
          setCode={act.setCode}
          name={act.name}
          setName={act.setName}
          academicBatch={act.academicBatch}
          setAcademicBatch={act.setAcademicBatch}
          semesterText={act.semesterText}
          setSemesterText={act.setSemesterText}
          formError={act.formError}
          isPending={act.createMutation.isPending || act.editMutation.isPending}
          onSubmit={handleFormSubmit}
          onClose={() => {
            act.setEditingClass(null);
            act.setDrawerOpen(false);
          }}
        />
      ) : null}

      {act.confirmToggle ? (
        <ConfirmDialog
          title={
            act.confirmToggle.isActive ? "Deactivate Class?" : "Activate Class?"
          }
          message={`Are you sure you want to ${act.confirmToggle.isActive ? "deactivate" : "activate"} ${act.confirmToggle.code} (${act.confirmToggle.name})?`}
          confirmLabel={act.confirmToggle.isActive ? "Deactivate" : "Activate"}
          destructive={act.confirmToggle.isActive}
          isPending={act.toggleMutation.isPending}
          onCancel={() => act.setConfirmToggle(null)}
          onConfirm={() =>
            act.toggleMutation.mutate({
              id: act.confirmToggle!.id,
              isActive: !act.confirmToggle!.isActive,
            })
          }
        />
      ) : null}

      {act.confirmDeleteClass ? (
        <ClassSafeDeleteModal
          target={act.confirmDeleteClass}
          isDeleting={act.deleteMutation.isPending}
          isDeactivating={act.toggleMutation.isPending}
          deleteError={act.deleteError}
          onCancel={() => {
            act.setDeleteError(null);
            act.setConfirmDeleteClass(null);
          }}
          onDeactivateInstead={() =>
            act.toggleMutation.mutate({
              id: act.confirmDeleteClass!.id,
              isActive: false,
            })
          }
          onConfirmDelete={() =>
            act.deleteMutation.mutate(act.confirmDeleteClass!.id)
          }
        />
      ) : null}
    </div>
  );
}
