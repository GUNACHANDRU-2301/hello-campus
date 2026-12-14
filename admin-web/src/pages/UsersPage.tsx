import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { adminApi } from "../api/endpoints";
import type {
  AssignRolePayload,
  CreateUserPayload,
  ProvisionedUserDto,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { BulkImportDrawer } from "../components/BulkImportDrawer";
import { DataTable } from "../components/DataTable";
import { Banner } from "../components/Feedback";
import { Modal } from "../components/Modal";
import { RoleAssignModal } from "../components/RoleAssignModal";
import { StudentEditModal } from "../components/StudentEditModal";
import { useToast } from "../components/ToastProvider";
import { USER_COLUMNS } from "../components/userColumns";
import { UserLifecycleModals } from "../components/UserLifecycleModals";
import { UserProvisionForm } from "../components/UserProvisionForm";
import { useUserLifecycle } from "../hooks/useUserLifecycle";

export function UsersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canWrite = Boolean(user?.permissions.includes("users:write"));
  const canAssignRoles =
    isCampusWideAdmin(user) &&
    Boolean(user?.permissions.includes("roles:assign"));
  const canAssignSuperAdmin = Boolean(user?.roles.includes("SUPER_ADMIN"));

  const [filterDeptId, setFilterDeptId] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [assignTarget, setAssignTarget] = useState<ProvisionedUserDto | null>(
    null,
  );
  const [assignError, setAssignError] = useState<string | null>(null);
  const [editStudentTarget, setEditStudentTarget] =
    useState<ProvisionedUserDto | null>(null);
  const [editStudentError, setEditStudentError] = useState<string | null>(null);

  const lifecycle = useUserLifecycle({
    actor: user,
    canWrite,
    canAssignRoles,
    canManageAdmins: canAssignSuperAdmin,
    onOpenAssign: (row) => {
      setAssignError(null);
      setAssignTarget(row);
    },
    onOpenEditStudent: (row) => {
      setEditStudentError(null);
      setEditStudentTarget(row);
    },
  });

  const departmentsQuery = useQuery({
    queryKey: ["admin", "departments"],
    queryFn: adminApi.listDepartments,
  });
  const classesQuery = useQuery({
    queryKey: ["admin", "classes", "all"],
    queryFn: () => adminApi.listClasses(),
  });
  const rolesQuery = useQuery({
    queryKey: ["admin", "roles"],
    enabled: canAssignRoles,
    queryFn: adminApi.listRoles,
  });
  const usersQuery = useQuery({
    queryKey: ["admin", "users", filterDeptId || "all"],
    queryFn: () => adminApi.listUsers(filterDeptId || undefined),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserPayload) => adminApi.createUser(payload),
    onSuccess: (created) => {
      const code =
        created.student?.rollNumber ??
        created.faculty?.staffId ??
        created.email;
      setDrawerOpen(false);
      setFormError(null);
      showToast({
        tone: "success",
        title: "User provisioned",
        message: `${created.fullName} (${code}) created. Password change required on first login.`,
      });
      lifecycle.invalidateUsers();
    },
    onError: (err) =>
      setFormError(
        err instanceof Error ? err.message : "Unable to provision user.",
      ),
  });

  const assignMutation = useMutation({
    mutationFn: (payload: AssignRolePayload) => adminApi.assignRole(payload),
    onSuccess: (assignment) => {
      setAssignTarget(null);
      setAssignError(null);
      showToast({
        tone: "success",
        title: "Role assigned",
        message: `Assigned ${assignment.displayName} (${assignment.scopeType}).`,
      });
      lifecycle.invalidateUsers();
    },
    onError: (err) =>
      setAssignError(
        err instanceof Error ? err.message : "Unable to assign role.",
      ),
  });

  const editStudentMutation = useMutation({
    mutationFn: (vars: {
      readonly userId: string;
      readonly fullName: string;
      readonly rollNumber: string;
    }) =>
      adminApi.updateStudentDetails(vars.userId, {
        fullName: vars.fullName,
        rollNumber: vars.rollNumber,
      }),
    onSuccess: (updated) => {
      setEditStudentTarget(null);
      setEditStudentError(null);
      showToast({
        tone: "success",
        title: "Student updated",
        message: `${updated.fullName} (${updated.student?.rollNumber ?? ""}) saved.`,
      });
      lifecycle.invalidateUsers();
    },
    onError: (err) =>
      setEditStudentError(
        err instanceof Error ? err.message : "Unable to update student details.",
      ),
  });

  return (
    <div data-testid="users-page" className="hc-page">
      <div className="hc-page-head">
        <div>
          <h1 className="hc-title">Users &amp; Role Assignments</h1>
          <p className="hc-subtitle">
            Provision students, faculty/staff, bulk CSV imports, and account
            security actions.
          </p>
        </div>
        {canWrite ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              data-testid="users-open-import-btn"
              onClick={() => setImportOpen(true)}
            >
              Bulk Import CSV
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-primary"
              data-testid="users-open-provision-btn"
              onClick={() => {
                setFormError(null);
                setDrawerOpen(true);
              }}
            >
              + Provision User
            </button>
          </div>
        ) : null}
      </div>

      {usersQuery.error ? (
        <Banner
          tone="danger"
          title="Failed to load users"
          message={
            usersQuery.error instanceof Error
              ? usersQuery.error.message
              : "Error"
          }
        />
      ) : (
        <DataTable
          testId="users-table"
          rows={usersQuery.data ?? []}
          columns={USER_COLUMNS}
          getRowKey={(u) => u.id}
          getSearchText={(u) =>
            `${u.fullName} ${u.email} ${u.student?.rollNumber ?? ""} ${u.faculty?.staffId ?? ""}`
          }
          searchPlaceholder="Search name, email, or ID..."
          isLoading={usersQuery.isLoading}
          emptyTitle="No users found"
          filterSlot={
            <select
              aria-label="Filter users by department"
              className="hc-select"
              style={{ width: 220 }}
              value={filterDeptId}
              onChange={(e) => setFilterDeptId(e.target.value)}
            >
              <option value="">All Visible Departments</option>
              {(departmentsQuery.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          }
          rowActions={
            canWrite || canAssignRoles ? lifecycle.buildRowActions : undefined
          }
        />
      )}

      {importOpen && canWrite ? (
        <BulkImportDrawer
          onClose={() => setImportOpen(false)}
          onCommitted={lifecycle.invalidateUsers}
        />
      ) : null}

      {drawerOpen && canWrite ? (
        <Modal
          variant="drawer"
          title="Provision Account"
          testId="provision-drawer"
          onClose={() => setDrawerOpen(false)}
        >
          {formError ? (
            <Banner
              tone="danger"
              title="Provisioning failed"
              message={formError}
              testId="users-feedback"
            />
          ) : null}
          <UserProvisionForm
            departments={departmentsQuery.data ?? []}
            classes={classesQuery.data ?? []}
            isPending={createMutation.isPending}
            onSubmitPayload={(payload) => {
              setFormError(null);
              createMutation.mutate(payload);
            }}
          />
        </Modal>
      ) : null}

      <UserLifecycleModals lifecycle={lifecycle} />

      {assignTarget && canAssignRoles ? (
        <RoleAssignModal
          targetUser={assignTarget}
          roles={rolesQuery.data ?? []}
          departments={departmentsQuery.data ?? []}
          canAssignSuperAdmin={canAssignSuperAdmin}
          isPending={assignMutation.isPending}
          errorMessage={assignError}
          onClose={() => setAssignTarget(null)}
          onAssign={(payload) => assignMutation.mutate(payload)}
        />
      ) : null}

      {editStudentTarget && canWrite ? (
        <StudentEditModal
          key={editStudentTarget.id}
          studentUser={editStudentTarget}
          departments={departmentsQuery.data ?? []}
          classes={classesQuery.data ?? []}
          isPending={editStudentMutation.isPending}
          errorMessage={editStudentError}
          onClose={() => {
            setEditStudentError(null);
            setEditStudentTarget(null);
          }}
          onSubmit={(payload) => {
            setEditStudentError(null);
            editStudentMutation.mutate({
              userId: editStudentTarget.id,
              fullName: payload.fullName,
              rollNumber: payload.rollNumber,
            });
          }}
        />
      ) : null}
    </div>
  );
}
