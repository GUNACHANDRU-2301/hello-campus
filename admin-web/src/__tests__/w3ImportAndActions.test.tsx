import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ProvisionedUserDto } from "../api/types";
import {
  HOD_USER,
  jsonRes,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

const STU_LOCKED: ProvisionedUserDto = {
  id: "u-stu-1",
  email: "s1@campus.edu",
  fullName: "Locked Student",
  isActive: true,
  mustRotatePassword: false,
  failedLoginAttempts: 5,
  lockedUntil: new Date(Date.now() + 60_000).toISOString(),
  roles: ["STUDENT"],
  assignments: [],
  student: {
    id: "sp1",
    rollNumber: "26CS01",
    departmentId: "dept-cs",
    classId: "cls-a",
  },
};

const ADMIN_ROW: ProvisionedUserDto = {
  id: "u-admin-1",
  email: "ca@campus.edu",
  fullName: "Campus Admin User",
  isActive: true,
  mustRotatePassword: false,
  roles: ["COLLEGE_ADMIN"],
  assignments: [
    {
      roleCode: "COLLEGE_ADMIN",
      displayName: "College Admin",
      scopeType: "CAMPUS",
      scopeId: "",
      isWebOnly: true,
    },
  ],
};

describe("Admin Web W3 CSV Bulk Import & User Lifecycle Actions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("handles CSV dry-run preview errors, commits valid faculty CSV with one-time passwords, and runs lifecycle actions", async () => {
    const usersList: ProvisionedUserDto[] = [{ ...STU_LOCKED }, ADMIN_ROW];
    let previewStep = 0;

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";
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
      if (url.endsWith("/api/v1/users/import/preview") && method === "POST") {
        previewStep += 1;
        const hasErr = previewStep === 1;
        return Promise.resolve(
          jsonRes(200, {
            preview: {
              dryRun: true,
              accountType: "FACULTY",
              totalRows: hasErr ? 2 : 1,
              validCount: 1,
              errorCount: hasErr ? 1 : 0,
              errors: hasErr
                ? [
                    {
                      rowNumber: 3,
                      field: "departmentCodes",
                      message: 'Department "NOPE" not found',
                    },
                  ]
                : [],
              previewRows: [
                {
                  rowNumber: 2,
                  email: "f1@campus.edu",
                  fullName: "Dr. One",
                  identifier: "FAC101",
                  departmentSummary: "CS",
                },
              ],
            },
          }),
        );
      }
      if (url.endsWith("/api/v1/users/import/commit") && method === "POST") {
        return Promise.resolve(
          jsonRes(201, {
            result: {
              committed: true,
              accountType: "FACULTY",
              importedCount: 1,
              skippedCount: 0,
              generatedPasswords: [
                {
                  rowNumber: 2,
                  email: "f1@campus.edu",
                  staffId: "FAC101",
                  fullName: "Dr. One",
                  temporaryPassword: "GenTemp!2026",
                },
              ],
            },
          }),
        );
      }
      if (url.endsWith("/api/v1/users/u-stu-1/unlock") && method === "POST") {
        usersList[0] = {
          ...usersList[0]!,
          failedLoginAttempts: 0,
          lockedUntil: null,
        };
        return Promise.resolve(jsonRes(200, { user: usersList[0] }));
      }
      if (
        url.endsWith("/api/v1/users/u-stu-1/reset-password") &&
        method === "POST"
      ) {
        return Promise.resolve(
          jsonRes(200, {
            user: { ...usersList[0], mustRotatePassword: true },
            generated: true,
            temporaryPassword: "ResetOneTime!99",
          }),
        );
      }
      if (
        url.endsWith("/api/v1/users/u-stu-1/deactivate") &&
        method === "POST"
      ) {
        return Promise.resolve(
          jsonRes(403, {
            error: { code: "FORBIDDEN", message: "Simulated server failure" },
          }),
        );
      }
      if (url.includes("/api/v1/users") && method === "GET") {
        return Promise.resolve(jsonRes(200, { users: usersList }));
      }
      return Promise.resolve(jsonRes(404, {}));
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-users"));
    await waitFor(() =>
      expect(screen.getByText("Locked Student")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("row-actions-u-admin-1")).toBeNull();

    await user.click(screen.getByTestId("users-open-import-btn"));
    await user.selectOptions(
      screen.getByTestId("bulk-account-type"),
      "FACULTY",
    );
    const csvFile = new File(
      [
        "email,fullName,staffId,initials,designation,departmentCodes,temporaryPassword\nf1@campus.edu,Dr. One,FAC101,DO,Prof,CS,\n",
      ],
      "faculty.csv",
      { type: "text/csv" },
    );
    await user.upload(screen.getByTestId("bulk-csv-input"), csvFile);
    await user.click(screen.getByTestId("bulk-preview-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("bulk-errors-table")).toHaveTextContent(
        'Department "NOPE" not found',
      ),
    );
    expect(screen.getByTestId("bulk-commit-btn")).toBeDisabled();

    await user.click(screen.getByTestId("bulk-preview-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("bulk-commit-btn")).not.toBeDisabled(),
    );
    await user.click(screen.getByTestId("bulk-commit-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("bulk-generated-passwords")).toHaveTextContent(
        "GenTemp!2026",
      ),
    );
    await user.click(screen.getByTestId("modal-close-btn"));

    await user.click(screen.getByTestId("row-actions-u-stu-1"));
    await user.click(screen.getByRole("menuitem", { name: "Unlock Account" }));
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() =>
      expect(screen.getByText("Account unlocked")).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId("row-actions-u-stu-1"));
    await user.click(screen.getByRole("menuitem", { name: "Reset Password" }));
    await user.click(screen.getByTestId("reset-password-submit-btn"));
    await waitFor(() =>
      expect(
        screen.getByTestId("generated-temp-password-box"),
      ).toHaveTextContent("ResetOneTime!99"),
    );
    await user.click(screen.getByTestId("modal-close-btn"));

    await user.click(screen.getByTestId("row-actions-u-stu-1"));
    await user.click(screen.getByRole("menuitem", { name: "Deactivate User" }));
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() =>
      expect(screen.getByText("Simulated server failure")).toBeInTheDocument(),
    );
  }, 15_000);
});
