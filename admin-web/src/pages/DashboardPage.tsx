import { useQuery } from "@tanstack/react-query";
import { Building2, GraduationCap, ShieldCheck, Users } from "lucide-react";

import { adminApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import {
  formatRoleLabel,
  getPrimaryWebRole,
  isCampusWideAdmin,
} from "../auth/roleUtils";
import { Banner } from "../components/Feedback";
import type { AdminSectionKey } from "../components/Layout";

export function DashboardPage({
  onNavigate,
}: {
  readonly onNavigate: (section: AdminSectionKey) => void;
}) {
  const { user } = useAuth();
  const campusWide = isCampusWideAdmin(user);

  const departmentsQuery = useQuery({
    queryKey: ["admin", "departments"],
    queryFn: adminApi.listDepartments,
  });
  const classesQuery = useQuery({
    queryKey: ["admin", "classes"],
    queryFn: () => adminApi.listClasses(),
  });
  const usersQuery = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => adminApi.listUsers(),
  });
  const rolesQuery = useQuery({
    queryKey: ["admin", "roles"],
    queryFn: adminApi.listRoles,
  });

  const anyError =
    departmentsQuery.error ??
    classesQuery.error ??
    usersQuery.error ??
    rolesQuery.error;
  const isLoading =
    departmentsQuery.isLoading ||
    classesQuery.isLoading ||
    usersQuery.isLoading ||
    rolesQuery.isLoading;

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

  return (
    <div
      data-testid="dashboard-page"
      style={{ display: "flex", flexDirection: "column", gap: 20 }}
    >
      <div>
        <h1 style={{ margin: "0 0 4px", fontSize: 24 }}>
          {campusWide ? "Institution Overview" : "Department Overview"}
        </h1>
        <p
          style={{ margin: 0, fontSize: 14, color: "var(--hc-text-secondary)" }}
        >
          Signed in as {formatRoleLabel(getPrimaryWebRole(user))}. Counts
          reflect live server state.
        </p>
      </div>

      {anyError ? (
        <Banner
          tone="danger"
          title="Could not load all dashboard metrics"
          message={
            anyError instanceof Error ? anyError.message : "Backend error"
          }
          testId="dashboard-error"
        />
      ) : null}

      <div className="hc-grid-stats">
        {[
          {
            label: "Departments",
            value: isLoading ? "..." : String(departments.length),
            sub: `${departments.filter((d) => d.isActive).length} active`,
            icon: Building2,
            target: "departments" as AdminSectionKey,
          },
          {
            label: "Classes & Sections",
            value: isLoading ? "..." : String(classes.length),
            sub: `${classes.filter((c) => c.isActive).length} active`,
            icon: GraduationCap,
            target: "classes" as AdminSectionKey,
          },
          {
            label: "Provisioned Users",
            value: isLoading ? "..." : String(users.length),
            sub: `${studentCount} students · ${facultyCount} faculty`,
            icon: Users,
            target: "users" as AdminSectionKey,
          },
          {
            label: "Configured Roles",
            value: isLoading ? "..." : String(roles.length),
            sub: `${roles.filter((r) => r.isWebOnly).length} web-only roles`,
            icon: ShieldCheck,
            target: "users" as AdminSectionKey,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              className="hc-card"
              data-testid={`stat-card-${card.target}-${card.label.toLowerCase().split(" ")[0]}`}
              style={{
                textAlign: "left",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  width: "100%",
                }}
              >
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
              <div
                style={{
                  fontSize: 30,
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                }}
              >
                {card.value}
              </div>
              <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
                {card.sub}
              </div>
            </button>
          );
        })}
      </div>

      <div className="hc-card">
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>
          Scope & Security Policy
        </h2>
        <p
          style={{
            margin: "0 0 12px",
            fontSize: 14,
            color: "var(--hc-text-secondary)",
            lineHeight: 1.55,
          }}
        >
          {campusWide
            ? "Campus administrators can manage departments, classes, campus timetables, day-order calendars, users, and scoped role assignments."
            : "Department Heads (HOD) are strictly scoped to their own department for classes, timetables, department calendar overrides, students, and faculty."}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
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
