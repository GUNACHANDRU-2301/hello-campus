import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminAppRouter } from "../App";
import { createAdminQueryClient } from "../api/queryClient";
import { setMemoryTokens } from "../api/tokenMemory";
import type { AuthUserDto } from "../api/types";
import { AuthProvider } from "../auth/AuthContext";
import { ThemeProvider } from "../theme/ThemeProvider";

function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderPortal(user: AuthUserDto) {
  setMemoryTokens("acc-test", "ref-test");
  const client = createAdminQueryClient();
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AuthProvider initialUser={user}>
          <AdminAppRouter />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

const COLLEGE_ADMIN_USER: AuthUserDto = {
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
  ],
  mustRotatePassword: false,
  assignments: [],
};

const HOD_USER: AuthUserDto = {
  id: "u-hod",
  email: "hod.cs@campus.edu",
  fullName: "CS HOD",
  department: "Computer Science",
  roles: ["DEPARTMENT_ADMIN"],
  permissions: [
    "departments:read",
    "classes:read",
    "classes:write",
    "users:read",
    "users:write",
    "roles:read",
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

describe("Admin Web W1 Dashboard, Departments, Classes, Users & Role Assignment", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders live dashboard counts, handles department conflicts cleanly, and creates students with DOB", async () => {
    const depts = [
      { id: "dept-cs", code: "CS", name: "Computer Science", isActive: true },
    ];
    const classes = [
      {
        id: "cls-a",
        departmentId: "dept-cs",
        departmentCode: "CS",
        code: "CS-A",
        name: "Section A",
        academicBatch: "2026-2028",
        semester: 1,
        isActive: true,
      },
    ];
    const usersList = [
      {
        id: "u-s1",
        email: "student1@campus.edu",
        fullName: "Sam Student",
        isActive: true,
        mustRotatePassword: true,
        roles: ["STUDENT"],
        student: {
          id: "sp1",
          rollNumber: "26CS01",
          departmentId: "dept-cs",
          classId: "cls-a",
        },
      },
    ];
    const roles = [
      {
        id: "r1",
        code: "DEPARTMENT_ADMIN",
        displayName: "Department Admin (HOD)",
        description: null,
        isSystem: true,
        isWebOnly: true,
        permissions: [],
      },
      {
        id: "r2",
        code: "SUPER_ADMIN",
        displayName: "Super Admin",
        description: null,
        isSystem: true,
        isWebOnly: true,
        permissions: [],
      },
    ];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const method = init?.method ?? "GET";
      const bodyStr = typeof init?.body === "string" ? init.body : "";
      if (url.endsWith("/api/v1/departments") && method === "GET")
        return Promise.resolve(jsonRes(200, { departments: depts }));
      if (url.endsWith("/api/v1/departments") && method === "POST") {
        const body = JSON.parse(bodyStr) as {
          code: string;
          name: string;
        };
        if (body.code === "CS")
          return Promise.resolve(
            jsonRes(409, {
              error: {
                code: "CONFLICT",
                message: "Department CS already exists",
              },
            }),
          );
        const created = {
          id: "dept-ec",
          code: body.code,
          name: body.name,
          isActive: true,
        };
        depts.push(created);
        return Promise.resolve(jsonRes(201, { department: created }));
      }
      if (url.includes("/api/v1/classes") && method === "GET")
        return Promise.resolve(jsonRes(200, { classes }));
      if (url.includes("/api/v1/users") && method === "GET")
        return Promise.resolve(jsonRes(200, { users: usersList }));
      if (url.endsWith("/api/v1/users") && method === "POST") {
        const body = JSON.parse(bodyStr) as {
          accountType: string;
          rollNumber?: string;
          dateOfBirth?: string;
          email: string;
          fullName: string;
        };
        expect(body.accountType).toBe("STUDENT");
        expect(body.dateOfBirth).toBe("2004-06-15");
        expect("password" in body).toBe(false);
        const created = {
          id: "u-s2",
          email: body.email,
          fullName: body.fullName,
          isActive: true,
          mustRotatePassword: true,
          roles: ["STUDENT"],
          student: {
            id: "sp2",
            rollNumber: body.rollNumber!,
            departmentId: "dept-cs",
            classId: "cls-a",
          },
        };
        usersList.push(created);
        return Promise.resolve(jsonRes(201, { user: created }));
      }
      if (url.endsWith("/api/v1/roles") && method === "GET")
        return Promise.resolve(jsonRes(200, { roles }));
      return Promise.resolve(
        jsonRes(404, { error: { code: "NOT_FOUND", message: "Not found" } }),
      );
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(COLLEGE_ADMIN_USER);

    await waitFor(() =>
      expect(screen.getByText("1 students · 0 faculty")).toBeInTheDocument(),
    );

    // Departments: conflict displays error without faking success
    await user.click(screen.getByTestId("nav-departments"));
    await waitFor(() =>
      expect(screen.getByTestId("dept-code-input")).toBeInTheDocument(),
    );
    await user.type(screen.getByTestId("dept-code-input"), "CS");
    await user.type(screen.getByTestId("dept-name-input"), "Duplicate CS");
    await user.click(screen.getByTestId("dept-create-btn"));
    await waitFor(() =>
      expect(
        screen.getByText("Department CS already exists"),
      ).toBeInTheDocument(),
    );

    // Users: student provisioning sends register number + DOB and confirms from server
    await user.click(screen.getByTestId("nav-users"));
    await waitFor(() =>
      expect(screen.getByTestId("provision-user-form")).toBeInTheDocument(),
    );
    await user.type(screen.getByTestId("provision-fullname"), "Maya Student");
    await user.type(screen.getByTestId("provision-email"), "maya@campus.edu");
    await user.type(screen.getByTestId("provision-roll-number"), "26CS02");
    await user.type(screen.getByTestId("provision-dob"), "2004-06-15");
    await user.selectOptions(
      screen.getByTestId("provision-student-class"),
      "cls-a",
    );
    await user.click(screen.getByTestId("provision-submit-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("users-feedback")).toHaveTextContent(
        "User provisioned",
      ),
    );

    // Role assign modal for COLLEGE_ADMIN hides SUPER_ADMIN option
    await user.click(screen.getByTestId("assign-role-btn-student1@campus.edu"));
    const roleSelect = screen.getByTestId("assign-role-select");
    expect(roleSelect).not.toHaveTextContent("SUPER_ADMIN");
  });

  it("scopes HOD UI to read-only departments, excludes admin account creation and role assign", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/departments")) {
        return Promise.resolve(
          jsonRes(200, {
            departments: [
              { id: "dept-cs", code: "CS", name: "CS", isActive: true },
            ],
          }),
        );
      }
      if (url.includes("/classes"))
        return Promise.resolve(jsonRes(200, { classes: [] }));
      if (url.includes("/users"))
        return Promise.resolve(jsonRes(200, { users: [] }));
      if (url.includes("/roles"))
        return Promise.resolve(jsonRes(200, { roles: [] }));
      return Promise.resolve(jsonRes(404, {}));
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await waitFor(() =>
      expect(screen.getByText("Department Overview")).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId("nav-departments"));
    await waitFor(() =>
      expect(screen.getByTestId("departments-page")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("dept-create-btn")).toBeNull();

    await user.click(screen.getByTestId("nav-users"));
    await waitFor(() =>
      expect(screen.getByTestId("provision-account-type")).toBeInTheDocument(),
    );
    const select = screen.getByTestId("provision-account-type");
    expect(select).not.toHaveTextContent("Super Admin");
    expect(select).not.toHaveTextContent("College Admin");
  });
});
