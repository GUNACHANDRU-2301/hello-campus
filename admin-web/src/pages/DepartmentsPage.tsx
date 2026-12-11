import { useQuery } from "@tanstack/react-query";

import { adminApi } from "../api/endpoints";
import type { DepartmentDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../components/DataTable";
import { DepartmentDrawer } from "../components/DepartmentDrawer";
import { Banner, StatusPill } from "../components/Feedback";
import { useDepartmentActions } from "../hooks/useDepartmentActions";

export function DepartmentsPage() {
  const { user } = useAuth();
  const canWrite =
    isCampusWideAdmin(user) &&
    Boolean(user?.permissions.includes("departments:write"));
  const act = useDepartmentActions();

  const listQuery = useQuery({
    queryKey: ["admin", "departments"],
    queryFn: adminApi.listDepartments,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    act.setFormError(null);
    const cleanName = act.name.trim();
    if (cleanName.length < 2) {
      act.setFormError("Department name must be at least 2 characters.");
      return;
    }
    if (act.editingDept) {
      act.updateMutation.mutate({ id: act.editingDept.id, name: cleanName });
      return;
    }
    const cleanCode = act.code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,24}$/.test(cleanCode)) {
      act.setFormError(
        "Department code must be 2-24 uppercase letters, numbers, or hyphens.",
      );
      return;
    }
    act.createMutation.mutate({ code: cleanCode, name: cleanName });
  };

  const columns: readonly DataTableColumn<DepartmentDto>[] = [
    {
      key: "code",
      label: "Code",
      sortValue: (d) => d.code,
      render: (d) => <strong>{d.code}</strong>,
    },
    {
      key: "name",
      label: "Name",
      sortValue: (d) => d.name,
      render: (d) => d.name,
    },
    {
      key: "status",
      label: "Status",
      sortValue: (d) => (d.isActive ? 1 : 0),
      render: (d) => (
        <StatusPill
          label={d.isActive ? "Active" : "Inactive"}
          tone={d.isActive ? "success" : "warning"}
        />
      ),
    },
  ];

  return (
    <div data-testid="departments-page" className="hc-page">
      <div className="hc-page-head">
        <div>
          <h1 className="hc-title">Departments</h1>
          <p className="hc-subtitle">
            {canWrite
              ? "Create and manage academic departments."
              : "Departments are managed by the College Admin."}
          </p>
        </div>
        {canWrite ? (
          <button
            type="button"
            className="hc-btn hc-btn-primary"
            data-testid="dept-open-create-btn"
            onClick={() => {
              act.setEditingDept(null);
              act.setCode("");
              act.setName("");
              act.setFormError(null);
              act.setDrawerOpen(true);
            }}
          >
            + Add Department
          </button>
        ) : null}
      </div>

      {!canWrite ? (
        <Banner
          tone="info"
          title="Read-Only Scope"
          message="Departments are managed by the College Admin."
          testId="departments-hod-note"
        />
      ) : null}
      {listQuery.error ? (
        <Banner
          tone="danger"
          title="Failed to load departments"
          message={
            listQuery.error instanceof Error ? listQuery.error.message : "Error"
          }
        />
      ) : (
        <DataTable
          testId="departments-table"
          rows={listQuery.data ?? []}
          columns={columns}
          getRowKey={(d) => d.id}
          getSearchText={(d) => `${d.code} ${d.name}`}
          searchPlaceholder="Search departments..."
          isLoading={listQuery.isLoading}
          emptyTitle="No departments found"
          rowActions={
            canWrite
              ? (dept) => [
                  {
                    label: "Rename",
                    onClick: () => {
                      act.setEditingDept(dept);
                      act.setCode(dept.code);
                      act.setName(dept.name);
                      act.setFormError(null);
                      act.setDrawerOpen(true);
                    },
                  },
                  {
                    label: dept.isActive ? "Deactivate" : "Activate",
                    danger: dept.isActive,
                    onClick: () => act.setConfirmToggleDept(dept),
                  },
                  {
                    label: "Delete",
                    danger: true,
                    onClick: () => {
                      act.setDeleteError(null);
                      act.setConfirmDeleteDept(dept);
                    },
                  },
                ]
              : undefined
          }
        />
      )}

      {act.drawerOpen && canWrite ? (
        <DepartmentDrawer
          editingDept={act.editingDept}
          code={act.code}
          setCode={act.setCode}
          name={act.name}
          setName={act.setName}
          formError={act.formError}
          isPending={
            act.createMutation.isPending || act.updateMutation.isPending
          }
          onSubmit={handleSubmit}
          onClose={() => act.setDrawerOpen(false)}
        />
      ) : null}

      {act.confirmToggleDept ? (
        <ConfirmDialog
          title={
            act.confirmToggleDept.isActive
              ? "Deactivate Department?"
              : "Activate Department?"
          }
          message={`Are you sure you want to ${act.confirmToggleDept.isActive ? "deactivate" : "activate"} ${act.confirmToggleDept.code} (${act.confirmToggleDept.name})?`}
          confirmLabel={
            act.confirmToggleDept.isActive ? "Deactivate" : "Activate"
          }
          destructive={act.confirmToggleDept.isActive}
          isPending={act.updateMutation.isPending}
          onCancel={() => act.setConfirmToggleDept(null)}
          onConfirm={() =>
            act.updateMutation.mutate({
              id: act.confirmToggleDept!.id,
              isActive: !act.confirmToggleDept!.isActive,
            })
          }
        />
      ) : null}

      {act.confirmDeleteDept ? (
        <ConfirmDialog
          title="Delete Department?"
          message={`Permanently delete ${act.confirmDeleteDept.name} (${act.confirmDeleteDept.code})? Only unreferenced departments can be deleted; if anything references it, deactivate it instead.`}
          confirmLabel="Delete"
          destructive
          isPending={act.deleteMutation.isPending}
          error={act.deleteError}
          onCancel={() => {
            act.setDeleteError(null);
            act.setConfirmDeleteDept(null);
          }}
          onConfirm={() => act.deleteMutation.mutate(act.confirmDeleteDept!.id)}
        />
      ) : null}
    </div>
  );
}
