import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  HOD_USER,
  jsonRes,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

describe("Admin Web Student Details Editing (Phase 2G-2)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("edits active & inactive student name and register number, shows read-only context, and handles 409 conflict", async () => {
    const depts = [
      { id: "d-cs", code: "CS", name: "Computer Science", isActive: true },
    ];
    const classes = [
      {
        id: "c-1",
        departmentId: "d-cs",
        departmentCode: "CS",
        code: "II-MCA-A",
        name: "II MCA Section A",
        academicBatch: "2025-2027",
        semester: 3,
        isActive: true,
      },
    ];
    let users = [
      {
        id: "u-stu-1",
        email: "ananya@campus.edu",
        fullName: "Ananya Old",
        isActive: true,
        mustRotatePassword: false,
        roles: ["STUDENT"],
        student: {
          id: "sp-1",
          rollNumber: "25MCA01",
          departmentId: "d-cs",
          classId: "c-1",
        },
      },
      {
        id: "u-stu-2",
        email: "ravi@campus.edu",
        fullName: "Ravi Inactive",
        isActive: false,
        mustRotatePassword: false,
        roles: ["STUDENT"],
        student: {
          id: "sp-2",
          rollNumber: "25MCA02",
          departmentId: "d-cs",
          classId: "c-1",
        },
      },
    ];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/v1/departments") && method === "GET") {
        return Promise.resolve(jsonRes(200, { departments: depts }));
      }
      if (url.includes("/api/v1/classes") && method === "GET") {
        return Promise.resolve(jsonRes(200, { classes }));
      }
      if (url.includes("/api/v1/users") && method === "GET") {
        return Promise.resolve(jsonRes(200, { users }));
      }
      const patchMatch = url.match(/\/api\/v1\/users\/([^/]+)$/);
      if (patchMatch && method === "PATCH") {
        const userId = patchMatch[1]!;
        const body = JSON.parse(
          typeof init?.body === "string" ? init.body : "{}",
        ) as {
          fullName?: string;
          rollNumber?: string;
        };
        if (
          body.rollNumber &&
          users.some(
            (u) => u.id !== userId && u.student?.rollNumber === body.rollNumber,
          )
        ) {
          return Promise.resolve(
            jsonRes(409, {
              error: {
                code: "CONFLICT",
                message:
                  "An account with this register number or staff ID already exists",
              },
            }),
          );
        }
        users = users.map((u) =>
          u.id === userId
            ? {
                ...u,
                ...(body.fullName ? { fullName: body.fullName } : {}),
                student: {
                  ...u.student,
                  ...(body.rollNumber ? { rollNumber: body.rollNumber } : {}),
                },
              }
            : u,
        );
        return Promise.resolve(
          jsonRes(200, { user: users.find((u) => u.id === userId)! }),
        );
      }
      return Promise.resolve(jsonRes(200, { roles: [] }));
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-users"));
    await waitFor(() =>
      expect(screen.getByText("Ananya Old")).toBeInTheDocument(),
    );

    // 1. Open Edit Student Details for active student & verify read-only context
    await user.click(screen.getByTestId("row-actions-u-stu-1"));
    await user.click(
      screen.getByRole("menuitem", { name: "Edit Student Details" }),
    );
    expect(screen.getByTestId("student-edit-readonly-dept")).toHaveTextContent(
      "CS — Computer Science",
    );
    expect(screen.getByTestId("student-edit-readonly-class")).toHaveTextContent(
      "II-MCA-A — II MCA Section A",
    );
    expect(screen.getByTestId("student-edit-readonly-batch")).toHaveTextContent(
      "2025-2027",
    );
    expect(
      screen.getByTestId("student-edit-readonly-semester"),
    ).toHaveTextContent("Semester 3");

    // 2. Duplicate register number shows 409 error in modal
    const rollInput = screen.getByTestId("student-edit-roll-input");
    await user.clear(rollInput);
    await user.type(rollInput, "25MCA02");
    await user.click(screen.getByTestId("student-edit-save-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("student-edit-error")).toHaveTextContent(
        "register number or staff ID already exists",
      ),
    );

    // 3. Valid update saves & refreshes table row
    const nameInput = screen.getByTestId("student-edit-name-input");
    await user.clear(nameInput);
    await user.type(nameInput, "Ananya Rao");
    await user.clear(rollInput);
    await user.type(rollInput, "25mca09");
    await user.click(screen.getByTestId("student-edit-save-btn"));

    await waitFor(() =>
      expect(screen.getByText("Ananya Rao")).toBeInTheDocument(),
    );
    expect(screen.getByText("25MCA09")).toBeInTheDocument();

    // 4. Works cleanly on inactive student accounts as well
    await user.click(screen.getByTestId("row-actions-u-stu-2"));
    await user.click(
      screen.getByRole("menuitem", { name: "Edit Student Details" }),
    );
    expect(screen.getByTestId("student-edit-modal")).toHaveTextContent(
      "Deactivated",
    );
    const inactName = screen.getByTestId("student-edit-name-input");
    await user.clear(inactName);
    await user.type(inactName, "Ravi Updated");
    await user.click(screen.getByTestId("student-edit-save-btn"));
    await waitFor(() =>
      expect(screen.getByText("Ravi Updated")).toBeInTheDocument(),
    );
  }, 20_000);
});
