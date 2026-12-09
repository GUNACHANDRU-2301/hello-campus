import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HOD_USER, renderPortal, urlFromInput } from "../test/portalFixtures";
import { createTimetableMockFetch } from "../test/timetableMockFetch";

describe("Admin Web Timetable Quick-Fill, Validation, Span Fill & Copy Row", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("applies II MCA preset (7 periods, P7=55m, 11:30-11:50 Break), highlights invalid Period 4, fills P1-P3 span, copies day row, omits courseCode and keeps 24h HH:mm", async () => {
    const fetchMock = createTimetableMockFetch();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-timetables"));
    await waitFor(() =>
      expect(screen.getByTestId("toggle-config-btn")).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId("toggle-config-btn"));

    await user.click(screen.getByTestId("preset-ii-mca-btn"));
    expect(screen.getByTestId("period-7-length")).toHaveValue(55);

    // Trigger Period 4 start >= end validation error and confirm highlight + blocked save
    await user.selectOptions(screen.getByTestId("period-4-end-hour"), "10");
    await user.selectOptions(screen.getByTestId("period-4-end-period"), "AM");
    await user.click(screen.getByTestId("save-config-btn"));
    expect(screen.getByTestId("config-validation-error")).toHaveTextContent(
      "Period 4: start must be before end",
    );
    expect(screen.getByTestId("period-card-4")).toHaveAttribute(
      "data-invalid",
      "true",
    );

    // Re-apply II MCA preset and save 7-period 24h config
    await user.click(screen.getByTestId("preset-ii-mca-btn"));
    await user.click(screen.getByTestId("save-config-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-grid")).toHaveTextContent("P7"),
    );
    expect(screen.getByTestId("timetable-grid")).toHaveTextContent(
      "After P3: Break (11:30 AM–11:50 AM)",
    );
    expect(screen.getByTestId("timetable-grid")).toHaveTextContent(
      "2:20 PM–3:15 PM",
    );

    // Open slot modal on Day 1 P1: no courseCode field, use 1-click Fill across P1-P3
    await user.click(screen.getByTestId("add-slot-d1-p1"));
    expect(screen.queryByTestId("slot-course-code")).toBeNull();
    await user.click(screen.getByTestId("fill-span-3"));
    await user.selectOptions(screen.getByTestId("slot-type-select"), "PROJECT");
    await user.type(screen.getByTestId("slot-course-title"), "Major Project");
    await user.type(screen.getByTestId("slot-room"), "Project Lab");
    await user.click(screen.getByTestId("slot-apply-btn"));

    expect(screen.getByTestId("grid-slot-d1-p1")).toHaveAttribute(
      "colspan",
      "3",
    );
    // Remaining periods (e.g. P7) stay valid empty cells
    expect(screen.getByTestId("add-slot-d1-p7")).toBeInTheDocument();

    // Copy Day 1 row into Day 2
    await user.selectOptions(screen.getByTestId("copy-row-1"), "2");
    expect(screen.getByTestId("grid-slot-d2-p1")).toHaveTextContent(
      "Major Project",
    );
    expect(screen.getByTestId("grid-slot-d2-p1")).toHaveAttribute(
      "colspan",
      "3",
    );

    // Save draft and verify payload omits courseCode and keeps 24h HH:mm in config & draft
    await user.click(screen.getByTestId("save-draft-btn"));
    const draftPut = fetchMock.mock.calls.find(
      (c) => urlFromInput(c[0]).endsWith("/draft") && c[1]?.method === "PUT",
    );
    const draftBody =
      typeof draftPut?.[1]?.body === "string" ? draftPut[1].body : "";
    expect(draftBody).toContain('"courseTitle":"Major Project"');
    expect(draftBody).toContain('"periodSpan":3');
    expect(draftBody).not.toContain('"courseCode"');

    const configPut = fetchMock.mock.calls.find(
      (c) => urlFromInput(c[0]).endsWith("/config") && c[1]?.method === "PUT",
    );
    expect(
      typeof configPut?.[1]?.body === "string" ? configPut[1].body : "",
    ).toContain('"endTime":"15:15"');
  }, 15_000);
});
