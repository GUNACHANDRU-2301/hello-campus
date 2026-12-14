import {
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  Sun,
  Users,
} from "lucide-react";
import React, { useState } from "react";

import { ADMIN_LEGAL_URLS } from "../config/legalUrls";
import type { AuthUserDto } from "../api/types";
import {
  canAccessEventsSection,
  formatRoleLabel,
  getPrimaryWebRole,
} from "../auth/roleUtils";
import { useTheme } from "../theme/ThemeProvider";
import { StatusPill } from "./Feedback";
import { BrandLogo } from "./Logo";

export type AdminSectionKey =
  | "dashboard"
  | "departments"
  | "classes"
  | "timetables"
  | "substitutions"
  | "calendar"
  | "announcements"
  | "events"
  | "users";

const NAV_ITEMS: ReadonlyArray<{
  readonly key: AdminSectionKey;
  readonly label: string;
  readonly icon: React.ComponentType<{ size?: number }>;
}> = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "departments", label: "Departments", icon: Building2 },
  { key: "classes", label: "Classes", icon: GraduationCap },
  { key: "timetables", label: "Timetable Builder", icon: CalendarClock },
  { key: "substitutions", label: "Substitutions", icon: Repeat },
  { key: "calendar", label: "Day-Order Calendar", icon: CalendarDays },
  { key: "announcements", label: "Announcements", icon: Megaphone },
  { key: "events", label: "Events", icon: CalendarRange },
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
  const [collapsed, setCollapsed] = useState(false);
  const webRole = getPrimaryWebRole(user);
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.key !== "events" || canAccessEventsSection(user),
  );
  const activeItem =
    NAV_ITEMS.find((item) => item.key === activeSection) ?? NAV_ITEMS[0]!;

  return (
    <div className="hc-shell" data-testid="admin-shell">
      <aside
        className="hc-sidebar"
        data-collapsed={collapsed}
        data-testid="admin-sidebar"
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: collapsed ? "center" : "space-between",
            gap: 8,
            padding: "4px 6px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BrandLogo size={36} />
            <div className="hc-nav-label">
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
          <button
            type="button"
            className="hc-nav-btn"
            style={{ width: "auto", padding: 6 }}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            data-testid="collapse-sidebar-btn"
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? (
              <PanelLeftOpen size={16} />
            ) : (
              <PanelLeftClose size={16} />
            )}
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                title={item.label}
                aria-label={item.label}
                data-testid={`nav-${item.key}`}
                className="hc-nav-btn"
                data-active={activeSection === item.key}
                onClick={() => onSelectSection(item.key)}
              >
                <Icon size={17} />
                <span className="hc-nav-label">{item.label}</span>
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
            aria-label={mode === "light" ? "Dark Mode" : "Light Mode"}
            data-testid="theme-toggle-btn"
            onClick={toggleMode}
          >
            {mode === "light" ? <Moon size={16} /> : <Sun size={16} />}
            <span className="hc-nav-label">
              {mode === "light" ? "Dark Mode" : "Light Mode"}
            </span>
          </button>
          <button
            type="button"
            className="hc-nav-btn"
            aria-label="Sign Out"
            data-testid="logout-btn"
            onClick={onSignOut}
          >
            <LogOut size={16} />
            <span className="hc-nav-label">Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="hc-main">
        <header className="hc-topbar">
          <div>
            <div className="hc-breadcrumbs" data-testid="topbar-breadcrumbs">
              <span>Hello Campus</span>
              <ChevronRight size={13} />
              <span>{activeItem.label}</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {activeItem.label}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>
                {user.fullName}
              </div>
              <div style={{ fontSize: 11, color: "var(--hc-text-secondary)" }}>
                {user.email}
                {user.department ? ` · ${user.department}` : ""}
              </div>
            </div>
            <StatusPill label={formatRoleLabel(webRole)} tone="info" />
          </div>
        </header>
        <main className="hc-content">{children}</main>
        <footer
          style={{
            padding: "12px 24px",
            borderTop: "1px solid var(--hc-border)",
            display: "flex",
            justifyContent: "flex-end",
            gap: 16,
            fontSize: 12,
            color: "var(--hc-text-secondary)",
          }}
        >
          <a
            href={ADMIN_LEGAL_URLS.privacyPolicy}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="admin-privacy-link"
            style={{ color: "var(--hc-accent-text)", fontWeight: 600 }}
          >
            Privacy Policy
          </a>
          <a
            href={ADMIN_LEGAL_URLS.deleteAccount}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="admin-delete-account-link"
            style={{ color: "var(--hc-text-secondary)" }}
          >
            Account Deletion
          </a>
        </footer>
      </div>
    </div>
  );
}
