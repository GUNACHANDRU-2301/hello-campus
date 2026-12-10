import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CalendarDayDto } from "../api/types";
import {
  HOD_USER,
  jsonRes,
  parseBody,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

describe("Admin Web W2 Academic Day-Order Calendar", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("manages Day-Order Calendar entries and blocks HOD invalid/403 updates without fake success", async () => {
    const todayPrefix = new Date().toISOString().slice(0, 7);
    const sampleDate = `${todayPrefix}-10`;
    const storedDays: CalendarDayDto[] = [
      {
        id: "cal-1",
        date: `${todayPrefix}-05`,
        scopeKey: "CAMPUS",
        departmentId: null,
        dayOrder: 2,
        isHoliday: false,
        holidayReason: null,
      },
    ];
    let errorMode: "none" | "403" | "400" = "none";

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/departments")) {
        return Promise.resolve(
          jsonRes(200, {
            departments: [
              {
                id: "dept-cs",
                code: "CS",
                name: "Computer Science",
                isActive: true,
              },
              {
                id: "dept-ec",
                code: "EC",
                name: "Electronics",
                isActive: true,
              },
            ],
          }),
        );
      }
      if (url.startsWith("/api/v1/calendar") && method === "GET")
        return Promise.resolve(jsonRes(200, { days: [...storedDays] }));
      if (url.endsWith("/api/v1/calendar") && method === "PUT") {
        if (errorMode === "403") {
          return Promise.resolve(
            jsonRes(403, {
              error: {
                code: "FORBIDDEN",
                message: "Access is restricted to your own department",
              },
            }),
          );
        }
        if (errorMode === "400") {
          return Promise.resolve(
            jsonRes(400, {
              error: {
                code: "VALIDATION_ERROR",
                message: "dayOrder is required when isHoliday is false",
              },
            }),
          );
        }
        const body = parseBody<{
          date: string;
          departmentId: string | null;
          dayOrder: number | null;
          isHoliday: boolean;
          holidayReason: string | null;
        }>(init);
        const created: CalendarDayDto = {
          id: `cal-${storedDays.length + 1}`,
          date: body.date,
          scopeKey: body.departmentId ?? "CAMPUS",
          departmentId: body.departmentId,
          dayOrder: body.isHoliday ? null : body.dayOrder,
          isHoliday: body.isHoliday,
          holidayReason: body.holidayReason,
        };
        const existingIdx = storedDays.findIndex(
          (d) => d.date === created.date && d.scopeKey === created.scopeKey,
        );
        if (existingIdx >= 0) {
          storedDays[existingIdx] = created;
        } else {
          storedDays.push(created);
        }
        return Promise.resolve(jsonRes(200, { calendarDay: created }));
      }
      return Promise.resolve(
        jsonRes(200, { classes: [], users: [], roles: [] }),
      );
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-calendar"));
    await waitFor(() =>
      expect(screen.getByTestId("calendar-page")).toBeInTheDocument(),
    );

    const scopeOptions = Array.from(
      screen.getByTestId<HTMLSelectElement>("cal-scope-select").options,
    ).map((o) => o.text);
    expect(scopeOptions).toEqual(["CS — Computer Science"]);

    // 1. Save a Day Order using the real { calendarDay } backend response
    await user.click(screen.getByTestId(`cal-cell-${sampleDate}`));
    await user.clear(screen.getByTestId("cal-day-order-input"));
    await user.type(screen.getByTestId("cal-day-order-input"), "3");
    await user.click(screen.getByTestId("cal-save-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("cal-success-banner")).toHaveTextContent(
        "Saved Day Order 3",
      ),
    );
    expect(screen.getByTestId("toast-success")).toHaveTextContent(
      "Saved Day Order 3",
    );
    expect(screen.queryByTestId("cal-error-banner")).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId(`cal-cell-${sampleDate}`)).toHaveTextContent(
        "Day 3",
      ),
    );

    // 2. Save a Holiday on the same date and verify grid updates immediately
    await user.click(screen.getByTestId("cal-holiday-checkbox"));
    await user.type(screen.getByTestId("cal-holiday-reason"), "Annual Day");
    await user.click(screen.getByTestId("cal-save-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("cal-success-banner")).toHaveTextContent(
        "Annual Day",
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId(`cal-cell-${sampleDate}`)).toHaveTextContent(
        "Holiday",
      ),
    );

    // 3. Real 403 and 400 errors display server messages without fake success
    const toastCountBeforeError =
      screen.queryAllByTestId("toast-success").length;
    errorMode = "403";
    await user.click(screen.getByTestId("cal-save-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("cal-error-banner")).toHaveTextContent(
        "restricted to your own department",
      ),
    );
    expect(screen.queryByTestId("cal-success-banner")).toBeNull();
    expect(screen.queryAllByTestId("toast-success")).toHaveLength(
      toastCountBeforeError,
    );

    errorMode = "400";
    await user.click(screen.getByTestId("cal-save-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("cal-error-banner")).toHaveTextContent(
        "dayOrder is required when isHoliday is false",
      ),
    );
    expect(screen.queryByTestId("cal-success-banner")).toBeNull();
    expect(screen.queryAllByTestId("toast-success")).toHaveLength(
      toastCountBeforeError,
    );
  });
});
