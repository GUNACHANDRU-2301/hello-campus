import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COLLEGE_ADMIN_USER,
  HOD_USER,
  renderPortal,
} from "../test/portalFixtures";
import { createTimetableMockFetch } from "../test/timetableMockFetch";

describe("Admin Web W2 Timetable Builder", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("edits TimetableConfig, handles 409 span faculty clash cleanly, saves draft, publishes, and shows audits", async () => {
    vi.stubGlobal("fetch", createTimetableMockFetch());
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-timetables"));
    await waitFor(() =>
      expect(
        screen.getByTestId("tt-missing-config-banner"),
      ).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId("toggle-config-btn"));
    await user.clear(screen.getByTestId("config-cycle-input"));
    await user.type(screen.getByTestId("config-cycle-input"), "5");
    await user.click(screen.getByTestId("save-config-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-success-banner")).toHaveTextContent(
        "5 day orders",
      ),
    );

    await user.click(screen.getByTestId("add-slot-d1-p1"));
    await user.selectOptions(
      screen.getByTestId("slot-type-select"),
      "PRACTICAL",
    );
    await user.clear(screen.getByTestId("slot-span-input"));
    await user.type(screen.getByTestId("slot-span-input"), "2");
    await user.type(screen.getByTestId("slot-course-code"), "CS204L");
    await user.type(screen.getByTestId("slot-course-title"), "OS Lab");
    await user.type(screen.getByTestId("slot-room"), "Lab-1");
    await user.click(screen.getByTestId("slot-faculty-fac-1"));
    await user.click(screen.getByTestId("slot-faculty-fac-2"));
    await user.click(screen.getByTestId("slot-apply-btn"));

    expect(screen.getByTestId("grid-slot-d1-p1")).toHaveAttribute(
      "colspan",
      "2",
    );

    await user.click(screen.getByTestId("save-draft-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-conflict-banner")).toHaveTextContent(
        "already assigned to CS-B P1-P2",
      ),
    );
    expect(screen.getByTestId("grid-slot-d1-p1")).toHaveClass(
      "hc-tt-cell-conflict",
    );

    await user.click(screen.getByTestId("edit-slot-d1-p1"));
    await user.click(screen.getByTestId("slot-faculty-fac-1"));
    await user.click(screen.getByTestId("slot-apply-btn"));
    await user.click(screen.getByTestId("save-draft-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-success-banner")).toHaveTextContent(
        "Draft v1 saved",
      ),
    );

    await waitFor(() =>
      expect(screen.getByTestId("publish-timetable-btn")).not.toBeDisabled(),
    );
    await user.click(screen.getByTestId("publish-timetable-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-success-banner")).toHaveTextContent(
        "Published timetable v1",
      ),
    );

    await user.click(screen.getByTestId("toggle-audit-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-audit-panel")).toHaveTextContent(
        "Dr. CS HOD",
      ),
    );
  }, 15_000);

  it("renders read-only Timetable Builder for College Admin / Super Admin with clear HOD-only note", async () => {
    vi.stubGlobal(
      "fetch",
      createTimetableMockFetch({
        config: {
          id: "cfg-1",
          classId: "cls-csa",
          dayOrderCycleLength: 5,
          periodsPerDay: 2,
          periods: [
            { periodNumber: 1, startTime: "09:00", endTime: "09:50" },
            { periodNumber: 2, startTime: "09:50", endTime: "10:40" },
          ],
          breaks: [],
        },
        published: {
          id: "tt-pub-1",
          classId: "cls-csa",
          academicTerm: "2026-EVEN",
          version: 1,
          status: "PUBLISHED",
          publishedAt: "2026-12-07T07:10:00.000Z",
          slots: [
            {
              id: "slot-1",
              dayOrder: 1,
              periodNumber: 1,
              periodSpan: 1,
              slotType: "THEORY",
              courseCode: "CS101",
              courseTitle: "Algorithms",
              room: "R1",
              batchOrSection: null,
              faculty: [
                {
                  facultyId: "fac-1",
                  initials: "AR",
                  fullName: "Prof. Alex Rivera",
                },
              ],
            },
          ],
        },
        audits: [
          {
            id: "aud-1",
            timetableId: "tt-pub-1",
            classId: "cls-csa",
            actorUserId: HOD_USER.id,
            actorName: "Dr. CS HOD",
            action: "TIMETABLE_PUBLISHED",
            summary: "Published timetable v1",
            createdAt: "2026-12-07T07:10:00.000Z",
          },
        ],
      }),
    );

    const user = userEvent.setup();
    renderPortal(COLLEGE_ADMIN_USER);

    await user.click(screen.getByTestId("nav-timetables"));
    await waitFor(() =>
      expect(screen.getByTestId("tt-readonly-note")).toHaveTextContent(
        "Only the department HOD can edit timetables",
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId("grid-slot-d1-p1")).toHaveTextContent("CS101"),
    );

    expect(screen.queryByTestId("toggle-config-btn")).toBeNull();
    expect(screen.queryByTestId("save-draft-btn")).toBeNull();
    expect(screen.queryByTestId("publish-timetable-btn")).toBeNull();
    expect(screen.queryByTestId("edit-slot-d1-p1")).toBeNull();
    expect(screen.queryByTestId("add-slot-d1-p2")).toBeNull();

    await user.click(screen.getByTestId("toggle-audit-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-audit-panel")).toHaveTextContent(
        "Dr. CS HOD",
      ),
    );
  }, 15_000);
});
