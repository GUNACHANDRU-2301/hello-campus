import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TimetableConfigDto, TimetableRecordDto } from "../api/types";
import { HOD_USER, renderPortal, urlFromInput } from "../test/portalFixtures";
import { createTimetableMockFetch } from "../test/timetableMockFetch";

function build6x6Config(): TimetableConfigDto {
  return {
    id: "cfg-6x6",
    classId: "cls-csa",
    dayOrderCycleLength: 6,
    periodsPerDay: 6,
    periods: [
      { periodNumber: 1, startTime: "09:00", endTime: "09:50" },
      { periodNumber: 2, startTime: "09:50", endTime: "10:40" },
      { periodNumber: 3, startTime: "10:40", endTime: "11:30" },
      { periodNumber: 4, startTime: "11:50", endTime: "12:40" },
      { periodNumber: 5, startTime: "12:40", endTime: "13:30" },
      { periodNumber: 6, startTime: "13:30", endTime: "14:20" },
    ],
    breaks: [
      {
        afterPeriod: 3,
        label: "Break",
        durationLabel: "20 min",
        startTime: "11:30",
        endTime: "11:50",
      },
    ],
  };
}

function build7x6PublishedWithHiddenP7(): TimetableRecordDto {
  return {
    id: "tt-pub-v4",
    classId: "cls-csa",
    academicTerm: "2026-EVEN",
    version: 4,
    status: "PUBLISHED",
    publishedAt: "2026-12-16T03:50:17.171Z",
    slots: [
      {
        id: "s-d1-p1",
        dayOrder: 1,
        periodNumber: 1,
        periodSpan: 3,
        slotType: "PROJECT",
        courseTitle: "Major Project",
        room: "AI-301",
        batchOrSection: null,
        faculty: [
          {
            facultyId: "fac-1",
            initials: "AR",
            fullName: "Prof. Alex Rivera",
          },
        ],
      },
      {
        id: "s-d1-p4",
        dayOrder: 1,
        periodNumber: 4,
        periodSpan: 3,
        slotType: "PROJECT",
        courseTitle: "Major Project",
        room: "AI-301",
        batchOrSection: null,
        faculty: [
          {
            facultyId: "fac-2",
            initials: "PN",
            fullName: "Prof. Priya Nair",
          },
        ],
      },
      {
        id: "s-d2-p7",
        dayOrder: 2,
        periodNumber: 7,
        periodSpan: 1,
        slotType: "LIBRARY",
        courseTitle: "Library Hour",
        room: "Central Library",
        batchOrSection: null,
        faculty: [],
      },
      {
        id: "s-d3-p7",
        dayOrder: 3,
        periodNumber: 7,
        periodSpan: 1,
        slotType: "PROJECT",
        courseTitle: "Major Project",
        room: "AI-301",
        batchOrSection: null,
        faculty: [
          {
            facultyId: "fac-2",
            initials: "PN",
            fullName: "Prof. Priya Nair",
          },
        ],
      },
    ],
  };
}

describe("Timetable Out-of-Bounds Recovery & Validation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes hidden P7 slots, blocks Save Draft & Copy Day until resolved, and preserves valid edits after recovery", async () => {
    const fetchMock = createTimetableMockFetch({
      config: build6x6Config(),
      published: build7x6PublishedWithHiddenP7(),
      failFirstDraftSave: false,
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-timetables"));
    await waitFor(() =>
      expect(
        screen.getByTestId("timetable-out-of-bounds-recovery"),
      ).toBeInTheDocument(),
    );

    // Valid P1-P3 and P4-P6 merged slots remain visible on the 6x6 grid.
    expect(screen.getByTestId("grid-slot-d1-p1")).toHaveAttribute(
      "colspan",
      "3",
    );
    expect(screen.getByTestId("grid-slot-d1-p4")).toHaveAttribute(
      "colspan",
      "3",
    );
    // Both P7 slots appear cleanly in the recovery UI without silent deletion.
    expect(screen.getByTestId("oob-slot-d2-p7")).toHaveTextContent(
      "Library Hour",
    );
    expect(screen.getByTestId("oob-slot-d3-p7")).toHaveTextContent(
      "Major Project",
    );

    // Save Draft blocks client-side with clear day & period details (no blind PUT).
    await user.click(screen.getByTestId("save-draft-btn"));
    expect(screen.getByTestId("timetable-conflict-banner")).toHaveTextContent(
      "Day 2, P7",
    );
    expect(screen.getByTestId("timetable-conflict-banner")).toHaveTextContent(
      "Day 3, P7",
    );
    expect(
      fetchMock.mock.calls.filter(
        (c) =>
          urlFromInput(c[0]).includes("/draft") && c[1]?.method === "PUT",
      ),
    ).toHaveLength(0);

    // Copy Day row blocks copying Day 2 while it still has invalid DO2 P7 slot.
    await user.selectOptions(screen.getByTestId("copy-row-2"), "4");
    expect(screen.getByTestId("timetable-conflict-banner")).toHaveTextContent(
      "Cannot copy Day 2 to Day 4",
    );

    // Reject invalid merged span exceeding P6 inside slot modal (DO2 P5 span 3 -> P7).
    await user.click(screen.getByTestId("add-slot-d2-p5"));
    await user.clear(screen.getByTestId("slot-span-input"));
    await user.type(screen.getByTestId("slot-span-input"), "3");
    await user.type(screen.getByTestId("slot-course-title"), "Oversized Lab");
    await user.type(screen.getByTestId("slot-room"), "Lab-2");
    await user.click(screen.getByTestId("slot-apply-btn"));
    expect(screen.getByTestId("slot-modal-error")).toHaveTextContent(
      "Day 2, P5 with span 3 (through P7) exceeds periodsPerDay (6)",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // Add valid unsaved edit on DO2 P1 and ensure it survives recovery cleanup.
    await user.click(screen.getByTestId("add-slot-d2-p1"));
    await user.type(screen.getByTestId("slot-course-title"), "Cloud Computing");
    await user.type(screen.getByTestId("slot-room"), "CR-102");
    await user.click(screen.getByTestId("slot-apply-btn"));
    expect(screen.getByTestId("grid-slot-d2-p1")).toHaveTextContent(
      "Cloud Computing",
    );

    // Recover DO2 P7 by moving it cleanly into DO2 P6.
    await user.click(screen.getByTestId("recover-edit-d2-p7"));
    await user.selectOptions(screen.getByTestId("slot-period-select"), "6");
    await user.click(screen.getByTestId("slot-apply-btn"));
    expect(screen.queryByTestId("oob-slot-d2-p7")).toBeNull();
    expect(screen.getByTestId("grid-slot-d2-p6")).toHaveTextContent(
      "Library Hour",
    );

    // Explicitly remove remaining DO3 P7 slot.
    await user.click(screen.getByTestId("recover-remove-d3-p7"));
    expect(
      screen.queryByTestId("timetable-out-of-bounds-recovery"),
    ).toBeNull();

    // Unsaved DO2 P1 edit + Day 1 P1-P3 / P4-P6 remain intact; Save Draft & Publish succeed.
    expect(screen.getByTestId("grid-slot-d2-p1")).toHaveTextContent(
      "Cloud Computing",
    );
    expect(screen.getByTestId("grid-slot-d1-p1")).toHaveAttribute(
      "colspan",
      "3",
    );
    expect(screen.getByTestId("grid-slot-d1-p4")).toHaveAttribute(
      "colspan",
      "3",
    );

    // Valid Copy Day now works cleanly after Day 2 is clean.
    await user.selectOptions(screen.getByTestId("copy-row-2"), "4");
    expect(screen.getByTestId("grid-slot-d4-p1")).toHaveTextContent(
      "Cloud Computing",
    );
    expect(screen.getByTestId("grid-slot-d4-p6")).toHaveTextContent(
      "Library Hour",
    );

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
  }, 20_000);

  it("warns in Config Editor when reducing periods from 7 to 6 and offers one-click Trim on overflowing span", async () => {
    const sevenPeriodConfig: TimetableConfigDto = {
      id: "cfg-7x6",
      classId: "cls-csa",
      dayOrderCycleLength: 6,
      periodsPerDay: 7,
      periods: [
        ...build6x6Config().periods,
        { periodNumber: 7, startTime: "14:20", endTime: "15:15" },
      ],
      breaks: build6x6Config().breaks,
    };

    const publishedWithSpanPast6: TimetableRecordDto = {
      id: "tt-pub-span",
      classId: "cls-csa",
      academicTerm: "2026-EVEN",
      version: 2,
      status: "PUBLISHED",
      publishedAt: "2026-12-16T03:50:17.171Z",
      slots: [
        {
          id: "s-d1-p5-span3",
          dayOrder: 1,
          periodNumber: 5,
          periodSpan: 3,
          slotType: "PRACTICAL",
          courseTitle: "ML Lab",
          room: "Lab-1",
          batchOrSection: null,
          faculty: [],
        },
      ],
    };

    vi.stubGlobal(
      "fetch",
      createTimetableMockFetch({
        config: sevenPeriodConfig,
        published: publishedWithSpanPast6,
        failFirstDraftSave: false,
      }),
    );
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-timetables"));
    await waitFor(() =>
      expect(screen.getByTestId("grid-slot-d1-p5")).toHaveAttribute(
        "colspan",
        "3",
      ),
    );

    // Reducing periods from 7 to 6 surfaces a non-destructive warning before saving config.
    await user.click(screen.getByTestId("toggle-config-btn"));
    await user.clear(screen.getByTestId("config-periods-count-input"));
    await user.type(screen.getByTestId("config-periods-count-input"), "6");
    expect(
      screen.getByTestId("config-out-of-bounds-warning"),
    ).toHaveTextContent("DO1 P5-P7 (ML Lab)");

    await user.click(screen.getByTestId("save-config-btn"));
    await waitFor(() =>
      expect(
        screen.getByTestId("timetable-out-of-bounds-recovery"),
      ).toBeInTheDocument(),
    );

    // Grid clips rendered colSpan cleanly to 2 (P5-P6) while Recovery offers Trim.
    expect(screen.getByTestId("grid-slot-d1-p5")).toHaveAttribute(
      "colspan",
      "2",
    );
    await user.click(screen.getByTestId("recover-trim-d1-p5"));
    expect(
      screen.queryByTestId("timetable-out-of-bounds-recovery"),
    ).toBeNull();
    expect(screen.getByTestId("grid-slot-d1-p5")).toHaveAttribute(
      "colspan",
      "2",
    );

    await user.click(screen.getByTestId("save-draft-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-success-banner")).toHaveTextContent(
        "Draft v1 saved",
      ),
    );
  }, 20_000);
});
