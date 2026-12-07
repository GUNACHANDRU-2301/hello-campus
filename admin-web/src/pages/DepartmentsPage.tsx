import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { adminApi } from "../api/endpoints";
import type { DepartmentDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../components/DataTable";
import { DepartmentDrawer } from "../components/DepartmentDrawer";
import { Banner, StatusPill } from "../components/Feedback";
import { useToast } from "../components/ToastProvider";

export function DepartmentsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canWrite =
    isCampusWideAdmin(user) &&
    Boolean(user?.permissions.includes("departments:write"));

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentDto | null>(null);
  const [confirmToggleDept, setConfirmToggleDept] =
    useState<DepartmentDto | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ["admin", "departments"],
    queryFn: adminApi.listDepartments,
  });

  const createMutation = useMutation({
    mutationFn: (input: { readonly code: string; readonly name: string }) =>
      adminApi.createDepartment(input),
    onSuccess: (created) => {
      setDrawerOpen(false);
      setCode("");
      setName("");
      setFormError(null);
      showToast({
        tone: "success",
        title: "Department created",
        message: `${created.code} (${created.name}) was saved by the server.`,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "departments"],
      });
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Request failed."),
  });

  const updateMutation = useMutation({
    mutationFn: (vars: {
      readonly id: string;
      readonly name?: string;
      readonly isActive?: boolean;
    }) =>
      adminApi.updateDepartment(vars.id, {
        ...(vars.name !== undefined ? { name: vars.name } : {}),
        ...(vars.isActive !== undefined ? { isActive: vars.isActive } : {}),
      }),
    onSuccess: (updated) => {
      setDrawerOpen(false);
      setEditingDept(null);
      setConfirmToggleDept(null);
      setFormError(null);
      showToast({
        tone: "success",
        title: "Department updated",
        message: `${updated.code} is now ${updated.isActive ? "Active" : "Inactive"}.`,
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "departments"],
      });
    },
    onError: (err) => {
      setConfirmToggleDept(null);
      setFormError(err instanceof Error ? err.message : "Request failed.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setFormError("Department name must be at least 2 characters.");
      return;
    }
    if (editingDept) {
      updateMutation.mutate({ id: editingDept.id, name: cleanName });
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,24}$/.test(cleanCode)) {
      setFormError(
        "Department code must be 2-24 uppercase letters, numbers, or hyphens.",
      );
      return;
    }
    createMutation.mutate({ code: cleanCode, name: cleanName });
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
              setEditingDept(null);
              setCode("");
              setName("");
              setFormError(null);
              setDrawerOpen(true);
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
                      setEditingDept(dept);
                      setCode(dept.code);
                      setName(dept.name);
                      setFormError(null);
                      setDrawerOpen(true);
                    },
                  },
                  {
                    label: dept.isActive ? "Deactivate" : "Activate",
                    danger: dept.isActive,
                    onClick: () => setConfirmToggleDept(dept),
                  },
                ]
              : undefined
          }
        />
      )}

      {drawerOpen && canWrite ? (
        <DepartmentDrawer
          editingDept={editingDept}
          code={code}
          setCode={setCode}
          name={name}
          setName={setName}
          formError={formError}
          isPending={createMutation.isPending || updateMutation.isPending}
          onSubmit={handleSubmit}
          onClose={() => setDrawerOpen(false)}
        />
      ) : null}

      {confirmToggleDept ? (
        <ConfirmDialog
          title={
            confirmToggleDept.isActive
              ? "Deactivate Department?"
              : "Activate Department?"
          }
          message={`Are you sure you want to ${confirmToggleDept.isActive ? "deactivate" : "activate"} ${confirmToggleDept.code} (${confirmToggleDept.name})?`}
          confirmLabel={confirmToggleDept.isActive ? "Deactivate" : "Activate"}
          destructive={confirmToggleDept.isActive}
          isPending={updateMutation.isPending}
          onCancel={() => setConfirmToggleDept(null)}
          onConfirm={() =>
            updateMutation.mutate({
              id: confirmToggleDept.id,
              isActive: !confirmToggleDept.isActive,
            })
          }
        />
      ) : null}
    </div>
  );
}
