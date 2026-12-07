import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { adminApi } from "../api/endpoints";
import type {
  AssignRolePayload,
  CreateUserPayload,
  ProvisionedUserDto,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { isCampusWideAdmin } from "../auth/roleUtils";
import { Banner, StatusPill } from "../components/Feedback";
import { RoleAssignModal } from "../components/RoleAssignModal";
import { UserProvisionForm } from "../components/UserProvisionForm";

export function UsersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canWrite = Boolean(user?.permissions.includes("users:write"));
  const canAssignRoles =
    isCampusWideAdmin(user) &&
    Boolean(user?.permissions.includes("roles:assign"));
  const canAssignSuperAdmin = Boolean(user?.roles.includes("SUPER_ADMIN"));

  const [filterDeptId, setFilterDeptId] = useState("");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    title: string;
    message: string;
  } | null>(null);
  const [assignTarget, setAssignTarget] = useState<ProvisionedUserDto | null>(
    null,
  );
  const [assignError, setAssignError] = useState<string | null>(null);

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
      setFeedback({
        tone: "success",
        title: "User provisioned",
        message: `${created.fullName} (${code}) created. Password change will be required on first login.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (err) => {
      setFeedback({
        tone: "danger",
        title: "Provisioning failed",
        message:
          err instanceof Error ? err.message : "Unable to provision user.",
      });
    },
  });

  const assignMutation = useMutation({
    mutationFn: (payload: AssignRolePayload) => adminApi.assignRole(payload),
    onSuccess: (assignment) => {
      setAssignTarget(null);
      setAssignError(null);
      setFeedback({
        tone: "success",
        title: "Role assigned",
        message: `Assigned ${assignment.displayName} (${assignment.scopeType}).`,
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (err) => {
      setAssignError(
        err instanceof Error ? err.message : "Unable to assign role.",
      );
    },
  });

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = usersQuery.data ?? [];
    if (!q) return list;
    return list.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.student?.rollNumber.toLowerCase().includes(q) ||
        u.faculty?.staffId.toLowerCase().includes(q),
    );
  }, [search, usersQuery.data]);

  return (
    <div
      data-testid="users-page"
      style={{ display: "flex", flexDirection: "column", gap: 20 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h1 style={{ margin: "0 0 4px", fontSize: 24 }}>
            Users & Role Assignments
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: 14,
              color: "var(--hc-text-secondary)",
            }}
          >
            Provision students, faculty/staff, and manage scoped permissions.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            aria-label="Search users"
            data-testid="users-search-input"
            className="hc-input"
            style={{ width: 220 }}
            placeholder="Search name, email, or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Filter users by department"
            className="hc-select"
            style={{ width: 210 }}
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
        </div>
      </div>

      {feedback ? (
        <Banner
          tone={feedback.tone}
          title={feedback.title}
          message={feedback.message}
          testId="users-feedback"
        />
      ) : null}

      {canWrite ? (
        <UserProvisionForm
          departments={departmentsQuery.data ?? []}
          classes={classesQuery.data ?? []}
          isPending={createMutation.isPending}
          onSubmitPayload={(payload) => {
            setFeedback(null);
            createMutation.mutate(payload);
          }}
        />
      ) : null}

      <div className="hc-card hc-table-wrap">
        {usersQuery.isLoading ? (
          <div>Loading users...</div>
        ) : usersQuery.error ? (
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
          <table className="hc-table">
            <thead>
              <tr>
                <th>Name / Email</th>
                <th>Register / Staff ID</th>
                <th>Roles</th>
                <th>Password Status</th>
                {canAssignRoles ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{row.fullName}</div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--hc-text-secondary)",
                      }}
                    >
                      {row.email}
                    </div>
                  </td>
                  <td style={{ fontWeight: 600 }}>
                    {row.student?.rollNumber ?? row.faculty?.staffId ?? "—"}
                  </td>
                  <td>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {row.roles.map((r) => (
                        <StatusPill key={r} label={r} tone="info" />
                      ))}
                    </div>
                  </td>
                  <td>
                    <StatusPill
                      label={
                        row.mustRotatePassword ? "Rotation Pending" : "Active"
                      }
                      tone={row.mustRotatePassword ? "warning" : "success"}
                    />
                  </td>
                  {canAssignRoles ? (
                    <td>
                      <button
                        type="button"
                        data-testid={`assign-role-btn-${row.email}`}
                        className="hc-btn hc-btn-secondary"
                        onClick={() => {
                          setAssignError(null);
                          setAssignTarget(row);
                        }}
                      >
                        Assign Role
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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
    </div>
  );
}
