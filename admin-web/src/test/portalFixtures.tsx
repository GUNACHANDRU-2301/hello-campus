import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";

import { AdminAppRouter } from "../App";
import { createAdminQueryClient } from "../api/queryClient";
import { setMemoryTokens } from "../api/tokenMemory";
import type { AuthUserDto } from "../api/types";
import { AuthProvider } from "../auth/AuthContext";
import { ToastProvider } from "../components/ToastProvider";
import { ThemeProvider } from "../theme/ThemeProvider";

export function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function urlFromInput(input: RequestInfo | URL): string {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;
}

export function parseBody<T>(init?: RequestInit): T {
  const raw = typeof init?.body === "string" ? init.body : "{}";
  return JSON.parse(raw) as T;
}

export function renderPortal(user: AuthUserDto) {
  setMemoryTokens("acc-test", "ref-test");
  const client = createAdminQueryClient();
  return render(
    <ThemeProvider>
      <ToastProvider>
        <QueryClientProvider client={client}>
          <AuthProvider initialUser={user}>
            <AdminAppRouter />
          </AuthProvider>
        </QueryClientProvider>
      </ToastProvider>
    </ThemeProvider>,
  );
}

export const COLLEGE_ADMIN_USER: AuthUserDto = {
  id: "u-ca",
  email: "collegeadmin@campus.edu",
  fullName: "College Admin",
  roles: ["COLLEGE_ADMIN"],
  permissions: [
    "departments:read",
    "departments:write",
    "classes:read",
    "classes:write",
    "users:read",
    "users:write",
    "roles:read",
    "roles:assign",
    "timetable:read_published",
    "timetable:read_all",
    "event:read",
    "event:submit",
    "event:manage_department",
    "event:manage_college",
    "event:approve",
  ],
  mustRotatePassword: false,
  assignments: [],
};

export const HOD_USER: AuthUserDto = {
  id: "u-hod-cs",
  email: "hod.cs@campus.edu",
  fullName: "Dr. CS HOD",
  department: "Computer Science",
  roles: ["DEPARTMENT_ADMIN"],
  permissions: [
    "departments:read",
    "classes:read",
    "users:read",
    "users:write",
    "roles:read",
    "timetable:read_published",
    "timetable:read_all",
    "timetable:manage",
    "calendar:read",
    "calendar:write",
    "event:read",
    "event:submit",
    "event:manage_department",
    "event:approve",
  ],
  mustRotatePassword: false,
  assignments: [
    {
      roleCode: "DEPARTMENT_ADMIN",
      displayName: "Department Admin (HOD)",
      scopeType: "DEPARTMENT",
      scopeId: "dept-cs",
      isWebOnly: true,
    },
  ],
};
