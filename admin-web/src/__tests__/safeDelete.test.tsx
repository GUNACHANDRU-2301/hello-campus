import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COLLEGE_ADMIN_USER,
  HOD_USER,
  jsonRes,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

describe("Admin Web Safe Delete for Classes and Departments", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("hides Delete from HOD, keeps dialog open with blocker message on 409, and deletes on 2xx", async () => {
    let depts = [
      { id: "d-busy", code: "CS", name: "Computer Science", isActive: true },
      { id: "d-empty", code: "BIO", name: "Biotechnology", isActive: true },
    ];
    let classes = [
      {
        id: "c-busy",
        departmentId: "d-busy",
        departmentCode: "CS",
        code: "CS-A",
        name: "CS Section A",
        academicBatch: "2026",
        semester: 1,
        isActive: true,
      },
      {
        id: "c-empty",
        departmentId: "d-busy",
        departmentCode: "CS",
        code: "CS-B",
        name: "CS Section B",
        academicBatch: "2026",
        semester: 1,
        isActive: true,
      },
    ];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/v1/departments") && method === "GET") {
        return Promise.resolve(jsonRes(200, { departments: depts }));
      }
      if (url.endsWith("/api/v1/departments/d-busy") && method === "DELETE") {
        return Promise.resolve(
          jsonRes(409, {
            error: {
              code: "CONFLICT",
              message:
                "Cannot delete department CS (Computer Science) because it is referenced by 2 classes, 1 student. Deactivate it instead.",
            },
          }),
        );
      }
      if (url.endsWith("/api/v1/departments/d-empty") && method === "DELETE") {
        const target = depts.find((d) => d.id === "d-empty")!;
        depts = depts.filter((d) => d.id !== "d-empty");
        return Promise.resolve(
          jsonRes(200, {
            deletedId: target.id,
            code: target.code,
            name: target.name,
          }),
        );
      }
      if (url.endsWith("/api/v1/classes/c-busy/dependencies") && method === "GET") {
        return Promise.resolve(
          jsonRes(200, {
            dependencies: {
              classId: "c-busy",
              code: "CS-A",
              name: "CS Section A",
              canDelete: false,
              totalDependencies: 4,
              summaryMessage: "Referenced by 3 students, 1 timetable. Deactivate it instead.",
              breakdown: {
                students: 3,
                roleAssignments: 3,
                timetableConfigs: 0,
                timetables: 1,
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
              },
            },
          }),
        );
      }
      if (url.endsWith("/api/v1/classes/c-empty/dependencies") && method === "GET") {
        return Promise.resolve(
          jsonRes(200, {
            dependencies: {
              classId: "c-empty",
              code: "CS-B",
              name: "CS Section B",
              canDelete: true,
              totalDependencies: 0,
              summaryMessage: null,
              breakdown: {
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
              },
            },
          }),
        );
      }
      if (url.includes("/api/v1/classes") && method === "GET") {
        return Promise.resolve(jsonRes(200, { classes }));
      }
      if (url.endsWith("/api/v1/classes/c-busy") && method === "DELETE") {
        return Promise.resolve(
          jsonRes(409, {
            error: {
              code: "CONFLICT",
              message:
                "Cannot delete class CS-A (CS Section A) because it is referenced by 3 students, 1 timetable. Deactivate it instead.",
            },
          }),
        );
      }
      if (url.endsWith("/api/v1/classes/c-empty") && method === "DELETE") {
        const target = classes.find((c) => c.id === "c-empty")!;
        classes = classes.filter((c) => c.id !== "c-empty");
        return Promise.resolve(
          jsonRes(200, {
            deletedId: target.id,
            code: target.code,
            name: target.name,
          }),
        );
      }
      if (url.includes("/api/v1/users")) {
        return Promise.resolve(jsonRes(200, { users: [] }));
      }
      if (url.endsWith("/api/v1/roles")) {
        return Promise.resolve(jsonRes(200, { roles: [] }));
      }
      return Promise.resolve(jsonRes(404, {}));
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    // 1. HOD sees neither department nor class row actions (including Delete)
    const hodView = renderPortal(HOD_USER);
    await user.click(screen.getByTestId("nav-departments"));
    await waitFor(() =>
      expect(screen.getByText("Computer Science")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("row-actions-d-empty")).toBeNull();
    await user.click(screen.getByTestId("nav-classes"));
    await waitFor(() =>
      expect(screen.getByText("CS Section B")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("row-actions-c-empty")).toBeNull();
    hodView.unmount();

    // 2. College Admin: referenced class returns 409, empty class succeeds with 200
    renderPortal(COLLEGE_ADMIN_USER);
    await user.click(screen.getByTestId("nav-classes"));
    await waitFor(() =>
      expect(screen.getByText("CS Section A")).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId("row-actions-c-busy"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByTestId("confirm-dialog")).toHaveTextContent(
      "CS Section A (CS-A)",
    );
    await waitFor(() =>
      expect(screen.getByTestId("class-delete-blocked-banner")).toHaveTextContent(
        "3 students, 1 timetable. Deactivate it instead.",
      ),
    );
    expect(screen.getByTestId("confirm-dialog-confirm")).toBeDisabled();
    expect(screen.getByTestId("class-delete-deactivate-btn")).toBeEnabled();
    expect(screen.queryByTestId("toast-success")).toBeNull();
    await user.click(screen.getByTestId("confirm-dialog-cancel"));

    await user.click(screen.getByTestId("row-actions-c-empty"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByTestId("confirm-dialog")).toHaveTextContent(
      "CS Section B (CS-B)",
    );
    await waitFor(() =>
      expect(screen.getByTestId("class-delete-code-input")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("confirm-dialog-confirm")).toBeDisabled();
    await user.type(screen.getByTestId("class-delete-code-input"), "CS-B");
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("toast-success")).toHaveTextContent("CS-B"),
    );
    await waitFor(() => expect(screen.queryByText("CS Section B")).toBeNull());

    // 3. College Admin: referenced dept returns 409, empty dept succeeds with 200
    await user.click(screen.getByTestId("nav-departments"));
    await waitFor(() =>
      expect(screen.getByText("Biotechnology")).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId("row-actions-d-busy"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByTestId("confirm-dialog")).toHaveTextContent(
      "Computer Science (CS)",
    );
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("confirm-dialog-error")).toHaveTextContent(
        "2 classes, 1 student. Deactivate it instead.",
      ),
    );
    await user.click(screen.getByTestId("confirm-dialog-cancel"));

    await user.click(screen.getByTestId("row-actions-d-empty"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByTestId("confirm-dialog")).toHaveTextContent(
      "Biotechnology (BIO)",
    );
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() =>
      expect(
        screen.getByText("BIO (Biotechnology) was deleted by the server."),
      ).toBeInTheDocument(),
    );
    await waitFor(() => expect(screen.queryByText("Biotechnology")).toBeNull());
  }, 20_000);
});
