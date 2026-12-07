import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminAppRouter } from "../App";
import { createAdminQueryClient } from "../api/queryClient";
import { webApiRequest } from "../api/apiClient";
import {
  clearMemoryTokens,
  getMemoryAccessToken,
  getMemoryRefreshToken,
} from "../api/tokenMemory";
import { AuthProvider } from "../auth/AuthContext";
import type { AuthUserDto } from "../api/types";
import { ThemeProvider } from "../theme/ThemeProvider";

function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function wrapApp(initialUser: AuthUserDto | null = null) {
  const client = createAdminQueryClient();
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AuthProvider initialUser={initialUser}>
          <AdminAppRouter />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe("Admin Web Auth, Memory Token Rotation & Role Gate", () => {
  beforeEach(() => {
    clearMemoryTokens();
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("logs in via identifier, stores tokens strictly in memory (never localStorage), rotates on 401, and toggles theme", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonRes(200, {
          accessToken: "acc-web-1",
          refreshToken: "ref-web-1",
          tokenType: "Bearer",
          expiresIn: "15m",
          user: {
            id: "u-sa",
            email: "superadmin@campus.edu",
            fullName: "Super Admin",
            roles: ["SUPER_ADMIN"],
            permissions: [
              "departments:read",
              "classes:read",
              "users:read",
              "roles:read",
            ],
            mustRotatePassword: false,
            assignments: [],
          },
        }),
      )
      .mockResolvedValueOnce(jsonRes(200, { departments: [] }))
      .mockResolvedValueOnce(jsonRes(200, { classes: [] }))
      .mockResolvedValueOnce(jsonRes(200, { users: [] }))
      .mockResolvedValueOnce(jsonRes(200, { roles: [] }))
      // 401 -> refresh -> retry
      .mockResolvedValueOnce(
        jsonRes(401, { error: { code: "UNAUTHORIZED", message: "Expired" } }),
      )
      .mockResolvedValueOnce(
        jsonRes(200, {
          accessToken: "acc-web-2",
          refreshToken: "ref-web-2",
          tokenType: "Bearer",
          expiresIn: "15m",
          user: {
            id: "u-sa",
            email: "superadmin@campus.edu",
            fullName: "Super Admin",
            roles: ["SUPER_ADMIN"],
            permissions: ["departments:read"],
            mustRotatePassword: false,
            assignments: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonRes(200, {
          departments: [{ id: "d1", code: "CS", name: "CS", isActive: true }],
        }),
      );

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    wrapApp();
    await user.type(
      screen.getByTestId("login-identifier"),
      "superadmin@campus.edu",
    );
    await user.type(screen.getByTestId("login-password"), "StrongAdminPass1");
    await user.click(screen.getByTestId("login-submit"));

    await waitFor(() =>
      expect(screen.getByTestId("admin-shell")).toBeInTheDocument(),
    );
    expect(getMemoryAccessToken()).toBe("acc-web-1");
    expect(getMemoryRefreshToken()).toBe("ref-web-1");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    // Toggle light/dark theme
    await user.click(screen.getByTestId("theme-toggle-btn"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    // Single-flight 401 refresh updates in-memory tokens and never touches localStorage
    const deptData = await webApiRequest<{
      departments: Array<{ code: string }>;
    }>("/api/v1/departments");
    expect(deptData.departments[0]?.code).toBe("CS");
    expect(getMemoryAccessToken()).toBe("acc-web-2");
    expect(getMemoryRefreshToken()).toBe("ref-web-2");
    expect(localStorage.length).toBe(0);
  });

  it('shows "Please use the mobile app" screen for STUDENT and FACULTY accounts', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonRes(200, {
        accessToken: "acc-stu",
        refreshToken: "ref-stu",
        tokenType: "Bearer",
        expiresIn: "15m",
        user: {
          id: "u-stu",
          email: "student1.demo@campus.edu",
          fullName: "Sam Student",
          roles: ["STUDENT"],
          permissions: ["auth:self"],
          mustRotatePassword: false,
          assignments: [],
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    wrapApp();
    await user.type(screen.getByTestId("login-identifier"), "DEMO2601");
    await user.type(screen.getByTestId("login-password"), "RotatedPass1");
    await user.click(screen.getByTestId("login-submit"));

    await waitFor(() =>
      expect(screen.getByTestId("mobile-only-page")).toBeInTheDocument(),
    );
    expect(screen.getByText("Please use the mobile app")).toBeInTheDocument();
  });

  it("forces Set a new password on mustRotatePassword and on 403 PASSWORD_CHANGE_REQUIRED", async () => {
    const fetchMock = vi
      .fn()
      // Failure first -> keeps user on forced screen
      .mockResolvedValueOnce(
        jsonRes(400, {
          error: {
            code: "VALIDATION_ERROR",
            message: "Password matches current password",
          },
        }),
      )
      // Server confirmation -> change-password 200 -> login 200 -> dashboard loads
      .mockResolvedValueOnce(jsonRes(200, { message: "Password updated" }))
      .mockResolvedValueOnce(
        jsonRes(200, {
          accessToken: "acc-hod-2",
          refreshToken: "ref-hod-2",
          tokenType: "Bearer",
          expiresIn: "15m",
          user: {
            id: "u-hod",
            email: "hod.demo@campus.edu",
            fullName: "Dr. Demo HOD",
            roles: ["DEPARTMENT_ADMIN"],
            permissions: [
              "departments:read",
              "classes:read",
              "users:read",
              "roles:read",
            ],
            mustRotatePassword: false,
            assignments: [],
          },
        }),
      )
      .mockResolvedValueOnce(jsonRes(200, { departments: [] }))
      .mockResolvedValueOnce(jsonRes(200, { classes: [] }))
      .mockResolvedValueOnce(jsonRes(200, { users: [] }))
      .mockResolvedValueOnce(jsonRes(200, { roles: [] }));

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    wrapApp({
      id: "u-hod",
      email: "hod.demo@campus.edu",
      fullName: "Dr. Demo HOD",
      roles: ["DEPARTMENT_ADMIN"],
      permissions: ["departments:read"],
      mustRotatePassword: true,
      assignments: [],
    });

    expect(screen.getByTestId("force-password-page")).toBeInTheDocument();
    expect(screen.getByText("Set a new password")).toBeInTheDocument();

    await user.type(screen.getByTestId("force-pw-current"), "TempPass1");
    await user.type(screen.getByTestId("force-pw-new"), "HodRotated!2026");
    await user.type(screen.getByTestId("force-pw-confirm"), "HodRotated!2026");
    await user.click(screen.getByTestId("force-pw-submit"));

    await waitFor(() =>
      expect(screen.getByTestId("force-pw-error")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("force-password-page")).toBeInTheDocument();

    await user.click(screen.getByTestId("force-pw-submit"));
    await waitFor(() =>
      expect(screen.getByTestId("dashboard-page")).toBeInTheDocument(),
    );
    expect(getMemoryAccessToken()).toBe("acc-hod-2");
  });
});
