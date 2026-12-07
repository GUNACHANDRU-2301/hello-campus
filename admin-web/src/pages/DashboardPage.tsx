import { useQuery } from "@tanstack/react-query";
import { Building2, GraduationCap, ShieldCheck, Users } from "lucide-react";

import { adminApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import {
  formatRoleLabel,
  getPrimaryWebRole,
  isCampusWideAdmin,
} from "../auth/roleUtils";
import { SkeletonBlock } from "../components/Feedback";
import type { AdminSectionKey } from "../components/Layout";

export function DashboardPage({
  onNavigate,
}: {
  readonly onNavigate: (section: AdminSectionKey) => void;
}) {
  const { user } = useAuth();
  const campusWide = isCampusWideAdmin(user);
  const perms = new Set(user?.permissions ?? []);

  const departmentsQuery = useQuery({
    queryKey: ["admin", "departments"],
    enabled: perms.has("departments:read"),
    queryFn: adminApi.listDepartments,
  });
  const classesQuery = useQuery({
    queryKey: ["admin", "classes"],
    enabled: perms.has("classes:read"),
    queryFn: () => adminApi.listClasses(),
  });
  const usersQuery = useQuery({
    queryKey: ["admin", "users"],
    enabled: perms.has("users:read"),
    queryFn: () => adminApi.listUsers(),
  });
  const rolesQuery = useQuery({
    queryKey: ["admin", "roles"],
    enabled: perms.has("roles:read"),
    queryFn: adminApi.listRoles,
  });

  const failedMetrics = [
    departmentsQuery.isError
      ? {
          name: "Departments",
          err: departmentsQuery.error,
          retry: departmentsQuery.refetch,
        }
      : null,
    classesQuery.isError
      ? {
          name: "Classes",
          err: classesQuery.error,
          retry: classesQuery.refetch,
        }
      : null,
    usersQuery.isError
      ? { name: "Users", err: usersQuery.error, retry: usersQuery.refetch }
      : null,
    rolesQuery.isError
      ? { name: "Roles", err: rolesQuery.error, retry: rolesQuery.refetch }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  const departments = departmentsQuery.data ?? [];
  const classes = classesQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const roles = rolesQuery.data ?? [];
  const studentCount = users.filter(
    (u) => Boolean(u.student) || u.roles.includes("STUDENT"),
  ).length;
  const facultyCount = users.filter(
    (u) => Boolean(u.faculty) || u.roles.includes("FACULTY"),
  ).length;

  const cards = [
    {
      label: "Departments",
      loading: departmentsQuery.isLoading,
      failed: departmentsQuery.isError,
      value: String(departments.length),
      sub: `${departments.filter((d) => d.isActive).length} active`,
      icon: Building2,
      target: "departments" as AdminSectionKey,
    },
    {
      label: "Classes & Sections",
      loading: classesQuery.isLoading,
      failed: classesQuery.isError,
      value: String(classes.length),
      sub: `${classes.filter((c) => c.isActive).length} active`,
      icon: GraduationCap,
      target: "classes" as AdminSectionKey,
    },
    {
      label: "Provisioned Users",
      loading: usersQuery.isLoading,
      failed: usersQuery.isError,
      value: String(users.length),
      sub: `${studentCount} students · ${facultyCount} faculty`,
      icon: Users,
      target: "users" as AdminSectionKey,
    },
    {
      label: "Configured Roles",
      loading: rolesQuery.isLoading,
      failed: rolesQuery.isError,
      value: String(roles.length),
      sub: `${roles.filter((r) => r.isWebOnly).length} web-only roles`,
      icon: ShieldCheck,
      target: "users" as AdminSectionKey,
    },
  ];

  return (
    <div data-testid="dashboard-page" className="hc-page">
      <div>
        <h1 className="hc-title">
          {campusWide ? "Institution Overview" : "Department Overview"}
        </h1>
        <p className="hc-subtitle">
          Signed in as {formatRoleLabel(getPrimaryWebRole(user))}. Counts
          reflect live server state.
        </p>
      </div>

      {failedMetrics.length > 0 ? (
        <div
          className="hc-banner hc-page-head"
          data-testid="dashboard-error"
          role="alert"
          style={{
            backgroundColor: "var(--hc-danger-bg)",
            color: "var(--hc-danger-fg)",
            borderColor: "var(--hc-danger-border)",
          }}
        >
          <div>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              Failed to load: {failedMetrics.map((m) => m.name).join(", ")}
            </div>
            <div style={{ fontSize: 13 }}>
              {failedMetrics
                .map(
                  (m) =>
                    `${m.name}: ${m.err instanceof Error ? m.err.message : "Request failed"}`,
                )
                .join(" | ")}
            </div>
          </div>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            data-testid="dashboard-retry-btn"
            onClick={() =>
              void Promise.all(failedMetrics.map((m) => m.retry()))
            }
          >
            Retry Failed
          </button>
        </div>
      ) : null}

      <div className="hc-grid-stats">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              className="hc-card hc-field"
              data-testid={`stat-card-${card.target}-${card.label.toLowerCase().split(" ")[0]}`}
              style={{ textAlign: "left", cursor: "pointer", gap: 10 }}
            >
              <div className="hc-page-head" style={{ width: "100%" }}>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--hc-text-secondary)",
                  }}
                >
                  {card.label}
                </span>
                <Icon size={18} />
              </div>
              {card.loading ? (
                <SkeletonBlock height={34} width="60%" />
              ) : (
                <div
                  style={{
                    fontSize: 30,
                    fontWeight: 700,
                    letterSpacing: "-0.02em",
                  }}
                >
                  {card.failed ? "—" : card.value}
                </div>
              )}
              <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
                {card.failed
                  ? "Unavailable (see error above)"
                  : card.loading
                    ? "Loading..."
                    : card.sub}
              </div>
            </button>
          );
        })}
      </div>

      <div className="hc-card">
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>
          Scope &amp; Security Policy
        </h2>
        <p
          className="hc-subtitle"
          style={{ marginBottom: 12, lineHeight: 1.55 }}
        >
          {campusWide
            ? "Campus administrators can manage departments, classes, campus timetables, day-order calendars, users, and scoped role assignments."
            : "Department Heads (HOD) are strictly scoped to their own department for timetable authoring, calendar overrides, and student/faculty provisioning. Departments and classes are managed by the College Admin."}
        </p>
        <div className="hc-row">
          <button
            type="button"
            className="hc-btn hc-btn-primary"
            onClick={() => onNavigate("timetables")}
          >
            Open Timetable Builder
          </button>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            onClick={() => onNavigate("calendar")}
          >
            Open Day-Order Calendar
          </button>
        </div>
      </div>
    </div>
  );
}
