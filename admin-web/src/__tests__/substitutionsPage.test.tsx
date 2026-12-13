import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SubstitutionDto } from "../api/substitutionsEndpoints";
import {
  HOD_USER,
  jsonRes,
  parseBody,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

describe("Admin Web Substitutions Page (HOD)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("picks class/date/period/substitute, shows 409 conflict clearly, creates on 201, and cancels cleanly", async () => {
    const items: SubstitutionDto[] = [];
    let failWithConflict = true;

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";

      if (url.startsWith("/api/v1/classes")) {
        return Promise.resolve(
          jsonRes(200, {
            classes: [
              { id: "cls-cs1", departmentId: "dept-cs", departmentCode: "CS", code: "CS-A", name: "CSE A", academicBatch: "2026", semester: 4, isActive: true },
              { id: "cls-ec1", departmentId: "dept-ec", departmentCode: "EC", code: "EC-A", name: "ECE A", academicBatch: "2026", semester: 4, isActive: true },
            ],
          }),
        );
      }
      if (url.startsWith("/api/v1/users")) {
        return Promise.resolve(
          jsonRes(200, {
            users: [
              {
                id: "u-f1",
                email: "f1@campus.edu",
                fullName: "Prof. Orig",
                isActive: true,
                roles: ["FACULTY"],
                faculty: { id: "fac-1", staffId: "F1", initials: "PO", departmentIds: ["dept-cs"] },
              },
              {
                id: "u-f2",
                email: "f2@campus.edu",
                fullName: "Prof. Sub",
                isActive: true,
                roles: ["FACULTY"],
                faculty: { id: "fac-2", staffId: "F2", initials: "PS", departmentIds: ["dept-cs"] },
              },
            ],
          }),
        );
      }
      if (url.startsWith("/api/v1/timetables/classes/cls-cs1")) {
        return Promise.resolve(
          jsonRes(200, {
            config: {
              dayOrderCycleLength: 6,
              periodsPerDay: 4,
              periods: [{ periodNumber: 1, startTime: "09:00", endTime: "09:50" }],
              breaks: [],
            },
            timetable: {
              id: "tt-1",
              classId: "cls-cs1",
              academicTerm: "2026-EVEN",
              version: 1,
              status: "PUBLISHED",
              publishedAt: "2026-12-01T00:00:00Z",
              slots: [
                {
                  id: "slot-1",
                  dayOrder: 1,
                  periodNumber: 1,
                  periodSpan: 1,
                  slotType: "THEORY",
                  courseTitle: "DBMS",
                  room: "101",
                  batchOrSection: null,
                  faculty: [{ facultyId: "fac-1", initials: "PO", fullName: "Prof. Orig" }],
                },
              ],
            },
          }),
        );
      }
      if (url.startsWith("/api/v1/calendar")) {
        return Promise.resolve(jsonRes(200, { days: [] }));
      }
      if (url.startsWith("/api/v1/substitutions") && method === "GET") {
        return Promise.resolve(jsonRes(200, { substitutions: [...items] }));
      }
      if (url.endsWith("/api/v1/substitutions") && method === "POST") {
        if (failWithConflict) {
          return Promise.resolve(
            jsonRes(409, {
              error: {
                code: "CONFLICT",
                message: "Faculty PS already has a scheduled class (CS-B P1) overlapping P1 on Day 1",
              },
            }),
          );
        }
        const body = parseBody<{ timetableSlotId: string; date: string; substituteFacultyId: string; reason?: string }>(init);
        const created: SubstitutionDto = {
          id: "sub-1",
          timetableSlotId: body.timetableSlotId,
          date: body.date,
          classId: "cls-cs1",
          classCode: "CS-A",
          departmentId: "dept-cs",
          dayOrder: 1,
          periodNumber: 1,
          periodSpan: 1,
          courseTitle: "DBMS",
          room: "101",
          originalFacultyId: "fac-1",
          originalFacultyInitials: "PO",
          originalFacultyName: "Prof. Orig",
          substituteFacultyId: body.substituteFacultyId,
          substituteFacultyInitials: "PS",
          substituteFacultyName: "Prof. Sub",
          reason: body.reason ?? null,
          createdBy: HOD_USER.id,
          status: "ACTIVE",
          cancelledAtIso: null,
          createdAtIso: "2026-12-13T09:00:00Z",
        };
        items.unshift(created);
        return Promise.resolve(jsonRes(201, { substitution: created }));
      }
      if (url.endsWith("/api/v1/substitutions/sub-1") && method === "DELETE") {
        items[0] = { ...items[0]!, status: "CANCELLED", cancelledAtIso: "2026-12-13T10:00:00Z" };
        return Promise.resolve(jsonRes(200, { substitution: items[0] }));
      }
      return Promise.resolve(jsonRes(200, {}));
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(await screen.findByTestId("nav-substitutions"));
    await screen.findByTestId("sub-empty-banner");

    const classSelect = screen.getByTestId("sub-class-select");
    expect(classSelect).toHaveTextContent("CS-A");
    expect(classSelect).not.toHaveTextContent("EC-A");

    await waitFor(() => expect(screen.getByTestId("sub-slot-select")).toHaveValue("slot-1"));
    await user.selectOptions(screen.getByTestId("sub-faculty-select"), "fac-2");
    await user.type(screen.getByTestId("sub-reason-input"), "Conference duty");

    // 409 clash displays clear banner without faking list item
    await user.click(screen.getByTestId("sub-submit-btn"));
    expect(await screen.findByTestId("sub-form-error")).toHaveTextContent(/overlapping P1/i);
    expect(screen.queryByTestId("substitutions-table")).not.toBeInTheDocument();

    failWithConflict = false;
    await user.click(screen.getByTestId("sub-submit-btn"));
    await waitFor(() => expect(screen.getByTestId("sub-row-sub-1")).toBeInTheDocument());
    expect(screen.getByTestId("sub-row-sub-1")).toHaveTextContent("Conference duty");

    await user.click(screen.getByTestId("sub-cancel-sub-1"));
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() => expect(screen.getByTestId("sub-row-sub-1")).toHaveTextContent("CANCELLED"));
  });
});
