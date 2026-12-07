import {
  Building2,
  CalendarClock,
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Moon,
  Sun,
  Users,
} from "lucide-react";
import React from "react";

import type { AuthUserDto } from "../api/types";
import { formatRoleLabel, getPrimaryWebRole } from "../auth/roleUtils";
import { useTheme } from "../theme/ThemeProvider";
import { StatusPill } from "./Feedback";
import { BrandLogo } from "./Logo";

export type AdminSectionKey =
  "dashboard" | "departments" | "classes" | "timetables" | "calendar" | "users";

const NAV_ITEMS: ReadonlyArray<{
  readonly key: AdminSectionKey;
  readonly label: string;
  readonly icon: React.ComponentType<{ size?: number }>;
}> = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "departments", label: "Departments", icon: Building2 },
  { key: "classes", label: "Classes", icon: GraduationCap },
  { key: "timetables", label: "Timetable Builder", icon: CalendarClock },
  { key: "calendar", label: "Day-Order Calendar", icon: CalendarDays },
  { key: "users", label: "Users & Roles", icon: Users },
];

export function AdminShellLayout({
  user,
  activeSection,
  onSelectSection,
  onSignOut,
  children,
}: {
  readonly user: AuthUserDto;
  readonly activeSection: AdminSectionKey;
  readonly onSelectSection: (section: AdminSectionKey) => void;
  readonly onSignOut: () => void;
  readonly children: React.ReactNode;
}) {
  const { mode, toggleMode } = useTheme();
  const webRole = getPrimaryWebRole(user);

  return (
    <div className="hc-shell" data-testid="admin-shell">
      <aside className="hc-sidebar">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "4px 6px",
          }}
        >
          <BrandLogo size={36} />
          <div>
            <div
              style={{
                fontWeight: 700,
                fontSize: 15,
                letterSpacing: "-0.02em",
              }}
            >
              Hello Campus
            </div>
            <div style={{ fontSize: 11, color: "#B8F500", fontWeight: 600 }}>
              Admin Portal
            </div>
          </div>
        </div>

        <nav
          style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                data-testid={`nav-${item.key}`}
                className="hc-nav-btn"
                data-active={activeSection === item.key}
                onClick={() => onSelectSection(item.key)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            paddingTop: 12,
          }}
        >
          <button
            type="button"
            className="hc-nav-btn"
            data-testid="theme-toggle-btn"
            onClick={toggleMode}
          >
            {mode === "light" ? <Moon size={16} /> : <Sun size={16} />}
            <span>{mode === "light" ? "Dark Mode" : "Light Mode"}</span>
          </button>
          <button
            type="button"
            className="hc-nav-btn"
            data-testid="logout-btn"
            onClick={onSignOut}
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="hc-main">
        <header className="hc-topbar">
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{user.fullName}</div>
            <div style={{ fontSize: 12, color: "var(--hc-text-secondary)" }}>
              {user.email}
              {user.department ? ` · ${user.department}` : ""}
            </div>
          </div>
          <StatusPill label={formatRoleLabel(webRole)} tone="info" />
        </header>

        <main className="hc-content">{children}</main>
      </div>
    </div>
  );
}
