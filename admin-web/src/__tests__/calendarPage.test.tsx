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
    let rejectNext = false;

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
        return Promise.resolve(jsonRes(200, { days: storedDays }));
      if (url.endsWith("/api/v1/calendar") && method === "PUT") {
        if (rejectNext) {
          return Promise.resolve(
            jsonRes(403, {
              error: {
                code: "FORBIDDEN",
                message: "Access is restricted to your own department",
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
        storedDays.push(created);
        return Promise.resolve(jsonRes(200, { day: created }));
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

    await user.click(screen.getByTestId(`cal-cell-${sampleDate}`));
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

    rejectNext = true;
    await user.click(screen.getByTestId("cal-save-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("cal-error-banner")).toHaveTextContent(
        "restricted to your own department",
      ),
    );
    expect(screen.queryByTestId("cal-success-banner")).toBeNull();
  });
});
