import React, { useState } from "react";

import type {
  AssignRolePayload,
  DepartmentDto,
  ProvisionedUserDto,
  RoleSummaryDto,
} from "../api/types";
import { Banner } from "./Feedback";

export function RoleAssignModal({
  targetUser,
  roles,
  departments,
  canAssignSuperAdmin,
  isPending,
  errorMessage,
  onClose,
  onAssign,
}: {
  readonly targetUser: ProvisionedUserDto;
  readonly roles: readonly RoleSummaryDto[];
  readonly departments: readonly DepartmentDto[];
  readonly canAssignSuperAdmin: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onClose: () => void;
  readonly onAssign: (payload: AssignRolePayload) => void;
}) {
  const assignableRoles = roles.filter(
    (r) => canAssignSuperAdmin || r.code !== "SUPER_ADMIN",
  );
  const [roleCode, setRoleCode] = useState(
    assignableRoles[0]?.code ?? "DEPARTMENT_ADMIN",
  );
  const [scopeType, setScopeType] =
    useState<AssignRolePayload["scopeType"]>("CAMPUS");
  const [scopeId, setScopeId] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    onAssign({
      targetUserId: targetUser.id,
      roleCode,
      scopeType,
      scopeId: scopeType === "CAMPUS" ? "" : scopeId.trim(),
    });
  };

  return (
    <div
      data-testid="role-assign-modal"
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 40,
      }}
    >
      <div className="hc-card" style={{ width: "100%", maxWidth: 440 }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>Assign Role</h2>
        <p
          style={{
            margin: "0 0 14px",
            fontSize: 13,
            color: "var(--hc-text-secondary)",
          }}
        >
          {targetUser.fullName} ({targetUser.email})
        </p>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          {errorMessage ? (
            <Banner
              tone="danger"
              title="Role assign failed"
              message={errorMessage}
            />
          ) : null}

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>Role</span>
            <select
              data-testid="assign-role-select"
              className="hc-select"
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value)}
              disabled={isPending}
            >
              {assignableRoles.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.displayName} ({r.code})
                </option>
              ))}
            </select>
          </label>

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span>Scope Type</span>
            <select
              data-testid="assign-scope-type"
              className="hc-select"
              value={scopeType}
              onChange={(e) => {
                setScopeType(e.target.value as AssignRolePayload["scopeType"]);
                setScopeId("");
              }}
              disabled={isPending}
            >
              <option value="CAMPUS">Campus</option>
              <option value="DEPARTMENT">Department</option>
              <option value="CLASS">Class</option>
              <option value="HOSTEL">Hostel</option>
            </select>
          </label>

          {scopeType === "DEPARTMENT" ? (
            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <span>Department</span>
              <select
                data-testid="assign-dept-select"
                className="hc-select"
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                disabled={isPending}
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </label>
          ) : scopeType !== "CAMPUS" ? (
            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <span>Scope Identifier</span>
              <input
                className="hc-input"
                placeholder="Class UUID or block code"
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                disabled={isPending}
              />
            </label>
          ) : null}

          <div
            style={{
              display: "flex",
              gap: 10,
              justifyContent: "flex-end",
              marginTop: 6,
            }}
          >
            <button
              type="button"
              className="hc-btn hc-btn-ghost"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="assign-role-confirm"
              className="hc-btn hc-btn-primary"
              disabled={isPending}
            >
              {isPending ? "Assigning..." : "Confirm Assignment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
