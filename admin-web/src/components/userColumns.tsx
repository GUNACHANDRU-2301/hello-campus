import type { ProvisionedUserDto } from "../api/types";
import type { DataTableColumn } from "./DataTable";
import { StatusPill } from "./Feedback";

export const USER_COLUMNS: readonly DataTableColumn<ProvisionedUserDto>[] = [
  {
    key: "name",
    label: "Name / Email",
    sortValue: (u) => u.fullName,
    render: (u) => (
      <div>
        <div style={{ fontWeight: 600 }}>{u.fullName}</div>
        <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
          {u.email}
        </div>
      </div>
    ),
  },
  {
    key: "code",
    label: "Register / Staff ID",
    sortValue: (u) => u.student?.rollNumber ?? u.faculty?.staffId ?? "",
    render: (u) => (
      <strong>{u.student?.rollNumber ?? u.faculty?.staffId ?? "—"}</strong>
    ),
  },
  {
    key: "roles",
    label: "Roles",
    render: (u) => (
      <div className="hc-row" style={{ gap: 6 }}>
        {u.roles.map((r) => (
          <StatusPill key={r} label={r} tone="info" />
        ))}
      </div>
    ),
  },
  {
    key: "passwordStatus",
    label: "Password Status",
    sortValue: (u) => (u.mustRotatePassword ? 0 : 1),
    render: (u) => (
      <StatusPill
        label={u.mustRotatePassword ? "Rotation Pending" : "Active"}
        tone={u.mustRotatePassword ? "warning" : "success"}
      />
    ),
  },
];
