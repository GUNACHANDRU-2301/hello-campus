import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COLLEGE_ADMIN_USER,
  jsonRes,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

const EMPTY_BREAKDOWN = {
  students: 0,
  roleAssignments: 0,
  timetableConfigs: 0,
  timetables: 0,
  slots: 0,
  facultyLinks: 0,
  substitutions: 0,
  attendanceSessions: 0,
  attendanceRecords: 0,
  assignments: 0,
  assignmentSubmissions: 0,
  materials: 0,
  announcements: 0,
  announcementTargets: 0,
  eventTargets: 0,
  notifications: 0,
  auditRecords: 0,
};

describe("Admin Web Class Code Editing and Deactivate Alternative", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("edits active/inactive class codes with 409 handling and offers Deactivate when delete is blocked", async () => {
    const depts = [
      { id: "d-cs", code: "CS", name: "Computer Science", isActive: true },
    ];
    let classes = [
      {
        id: "c-act",
        departmentId: "d-cs",
        departmentCode: "CS",
        code: "CS-A",
        name: "CS Section A",
        academicBatch: "2026-2028",
        semester: 1,
        isActive: true,
      },
      {
        id: "c-inact",
        departmentId: "d-cs",
        departmentCode: "CS",
        code: "CS-OLD",
        name: "Old Section",
        academicBatch: "2025-2027",
        semester: 2,
        isActive: false,
      },
    ];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/v1/departments") && method === "GET") {
        return Promise.resolve(jsonRes(200, { departments: depts }));
      }
      if (url.endsWith("/api/v1/classes/c-act/dependencies") && method === "GET") {
        return Promise.resolve(
          jsonRes(200, {
            dependencies: {
              classId: "c-act",
              code: "CS-A",
              name: "CS Section A",
              canDelete: false,
              totalDependencies: 2,
              summaryMessage: "Referenced by 2 students. Deactivate it instead.",
              breakdown: { ...EMPTY_BREAKDOWN, students: 2 },
            },
          }),
        );
      }
      if (url.includes("/api/v1/classes") && method === "GET") {
        return Promise.resolve(jsonRes(200, { classes }));
      }
      const patchMatch = url.match(/\/api\/v1\/classes\/([^/]+)$/);
      if (patchMatch && method === "PATCH") {
        const id = patchMatch[1]!;
        const body = JSON.parse(
          typeof init?.body === "string" ? init.body : "{}",
        ) as {
          code?: string;
          name?: string;
          isActive?: boolean;
        };
        if (
          body.code &&
          classes.some((c) => c.id !== id && c.code === body.code)
        ) {
          return Promise.resolve(
            jsonRes(409, {
              error: {
                code: "CONFLICT",
                message: `Class ${body.code} already exists in department`,
              },
            }),
          );
        }
        classes = classes.map((c) =>
          c.id === id
            ? {
                ...c,
                ...(body.code !== undefined ? { code: body.code } : {}),
                ...(body.name !== undefined ? { name: body.name } : {}),
                ...(body.isActive !== undefined
                  ? { isActive: body.isActive }
                  : {}),
              }
            : c,
        );
        return Promise.resolve(
          jsonRes(200, { class: classes.find((c) => c.id === id)! }),
        );
      }
      return Promise.resolve(jsonRes(200, { users: [], roles: [] }));
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(COLLEGE_ADMIN_USER);

    await user.click(screen.getByTestId("nav-classes"));
    await waitFor(() =>
      expect(screen.getByText("CS Section A")).toBeInTheDocument(),
    );

    // 1. Edit inactive class -> duplicate 409 -> then valid unique code
    await user.click(screen.getByTestId("row-actions-c-inact"));
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(screen.getByTestId("class-drawer")).toHaveTextContent(
      "Edit Class Section",
    );
    expect(screen.getByTestId("class-drawer")).toHaveTextContent("Inactive");
    const codeInput = screen.getByTestId("class-code-input");
    await user.clear(codeInput);
    await user.type(codeInput, "CS-A");
    await user.click(screen.getByTestId("class-save-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("class-feedback")).toHaveTextContent(
        "Class CS-A already exists in department",
      ),
    );

    await user.clear(codeInput);
    await user.type(codeInput, "cs-b2");
    await user.click(screen.getByTestId("class-save-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("toast-success")).toHaveTextContent("CS-B2"),
    );
    await waitFor(() => expect(screen.getByText("CS-B2")).toBeInTheDocument());

    // 2. Delete blocked -> Deactivate alternative succeeds
    await user.click(screen.getByTestId("row-actions-c-act"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await waitFor(() =>
      expect(screen.getByTestId("class-delete-dependencies")).toHaveTextContent(
        "Student enrollments: 2",
      ),
    );
    await user.click(screen.getByTestId("class-delete-deactivate-btn"));
    await waitFor(() =>
      expect(screen.getByText(/CS-A is now Inactive\./)).toBeInTheDocument(),
    );
  }, 20_000);
});
