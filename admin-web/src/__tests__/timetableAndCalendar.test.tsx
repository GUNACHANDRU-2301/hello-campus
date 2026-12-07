import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminAppRouter } from "../App";
import { createAdminQueryClient } from "../api/queryClient";
import { setMemoryTokens } from "../api/tokenMemory";
import type {
  AuthUserDto,
  CalendarDayDto,
  TimetableAuditDto,
  TimetableConfigDto,
  TimetableRecordDto,
  TimetableVersionSummaryDto,
} from "../api/types";
import { AuthProvider } from "../auth/AuthContext";
import { ThemeProvider } from "../theme/ThemeProvider";

function parseBody<T>(init?: RequestInit): T {
  const raw = typeof init?.body === "string" ? init.body : "{}";
  return JSON.parse(raw) as T;
}

function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderPortal(user: AuthUserDto) {
  setMemoryTokens("acc-w2", "ref-w2");
  const client = createAdminQueryClient();
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AuthProvider initialUser={user}>
          <AdminAppRouter />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

const HOD_USER: AuthUserDto = {
  id: "u-hod-cs",
  email: "hod.cs@campus.edu",
  fullName: "Dr. CS HOD",
  department: "Computer Science",
  roles: ["DEPARTMENT_ADMIN"],
  permissions: [
    "departments:read",
    "classes:read",
    "classes:write",
    "users:read",
    "roles:read",
    "timetable:read_published",
    "timetable:manage",
    "calendar:read",
    "calendar:write",
  ],
  mustRotatePassword: false,
  assignments: [
    {
      roleCode: "DEPARTMENT_ADMIN",
      displayName: "Department Admin (HOD)",
      scopeType: "DEPARTMENT",
      scopeId: "dept-cs",
      isWebOnly: true,
    },
  ],
};

describe("Admin Web W2 Timetable Builder & Day-Order Calendar", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("edits TimetableConfig, handles 409 span faculty clash cleanly, saves draft, publishes, and shows audits", async () => {
    let storedConfig: TimetableConfigDto | null = null;
    let storedDraft: TimetableRecordDto | null = null;
    let storedPublished: TimetableRecordDto | null = null;
    let draftSaveAttempts = 0;
    const versions: TimetableVersionSummaryDto[] = [];
    const audits: TimetableAuditDto[] = [];

    const fetchMock = vi.fn(
      (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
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
              ],
            }),
          );
        }
        if (url.endsWith("/api/v1/classes")) {
          return Promise.resolve(
            jsonRes(200, {
              classes: [
                {
                  id: "cls-csa",
                  departmentId: "dept-cs",
                  departmentCode: "CS",
                  code: "CS-A",
                  name: "CS Section A",
                  academicBatch: "2026-2028",
                  semester: 2,
                  isActive: true,
                },
              ],
            }),
          );
        }
        if (url.endsWith("/api/v1/users")) {
          return Promise.resolve(
            jsonRes(200, {
              users: [
                {
                  id: "u-fac-1",
                  email: "fac1@campus.edu",
                  fullName: "Prof. Alex Rivera",
                  isActive: true,
                  roles: ["FACULTY"],
                  faculty: {
                    id: "fac-1",
                    staffId: "FAC01",
                    initials: "AR",
                    departmentIds: ["dept-cs"],
                  },
                },
                {
                  id: "u-fac-2",
                  email: "fac2@campus.edu",
                  fullName: "Prof. Priya Nair",
                  isActive: true,
                  roles: ["FACULTY"],
                  faculty: {
                    id: "fac-2",
                    staffId: "FAC02",
                    initials: "PN",
                    departmentIds: ["dept-cs"],
                  },
                },
              ],
            }),
          );
        }
        if (url.endsWith("/api/v1/roles")) {
          return Promise.resolve(jsonRes(200, { roles: [] }));
        }
        if (url.endsWith("/api/v1/timetables/classes/cls-csa/versions")) {
          return Promise.resolve(jsonRes(200, { versions }));
        }
        if (
          url.endsWith("/api/v1/timetables/classes/cls-csa/config") &&
          method === "GET"
        ) {
          if (!storedConfig) {
            return Promise.resolve(
              jsonRes(404, {
                error: { code: "NOT_FOUND", message: "Missing" },
              }),
            );
          }
          return Promise.resolve(jsonRes(200, { config: storedConfig }));
        }
        if (
          url.endsWith("/api/v1/timetables/classes/cls-csa/config") &&
          method === "PUT"
        ) {
          const body = parseBody<{
            dayOrderCycleLength: number;
            periodsPerDay: number;
            periods: TimetableConfigDto["periods"];
            breaks: TimetableConfigDto["breaks"];
          }>(init);
          storedConfig = { id: "cfg-1", classId: "cls-csa", ...body };
          audits.unshift({
            id: `aud-${audits.length + 1}`,
            timetableId: null,
            classId: "cls-csa",
            actorUserId: HOD_USER.id,
            actorName: HOD_USER.fullName,
            action: "TIMETABLE_CONFIG_UPDATED",
            summary: `Updated periods (${body.periodsPerDay}) & cycle (${body.dayOrderCycleLength})`,
            createdAt: "2026-12-07T07:00:00.000Z",
          });
          return Promise.resolve(jsonRes(200, { config: storedConfig }));
        }
        if (
          url.includes("/api/v1/timetables/classes/cls-csa/draft") &&
          method === "GET"
        ) {
          return Promise.resolve(jsonRes(200, { draft: storedDraft }));
        }
        if (
          url.includes("/api/v1/timetables/classes/cls-csa/draft") &&
          method === "PUT"
        ) {
          draftSaveAttempts += 1;
          if (draftSaveAttempts === 1) {
            return Promise.resolve(
              jsonRes(409, {
                error: {
                  code: "CONFLICT",
                  message: "Faculty timetable conflict detected",
                  details: [
                    {
                      field: "dayOrder:1,period:1",
                      message:
                        "Faculty AR conflict on Day 1 periods P1-P2 (already assigned to CS-B P1-P2)",
                    },
                  ],
                },
              }),
            );
          }
          const body = parseBody<{
            academicTerm: string;
            slots: Array<{
              dayOrder: number;
              periodNumber: number;
              periodSpan: number;
              slotType: "THEORY" | "PRACTICAL" | "PROJECT" | "LIBRARY" | "FREE";
              courseCode: string;
              courseTitle: string;
              room: string;
              batchOrSection: string | null;
              facultyIds: string[];
            }>;
          }>(init);
          storedDraft = {
            id: "tt-draft-1",
            classId: "cls-csa",
            academicTerm: body.academicTerm,
            version: 1,
            status: "DRAFT",
            publishedAt: null,
            slots: body.slots.map((s, idx) => ({
              id: `slot-${idx + 1}`,
              dayOrder: s.dayOrder,
              periodNumber: s.periodNumber,
              periodSpan: s.periodSpan,
              slotType: s.slotType,
              courseCode: s.courseCode,
              courseTitle: s.courseTitle,
              room: s.room,
              batchOrSection: s.batchOrSection ?? null,
              faculty: s.facultyIds.map((fid) => ({
                facultyId: fid,
                initials: fid === "fac-1" ? "AR" : "PN",
                fullName:
                  fid === "fac-1" ? "Prof. Alex Rivera" : "Prof. Priya Nair",
              })),
            })),
          };
          versions.splice(0, versions.length, {
            id: storedDraft.id,
            classId: "cls-csa",
            academicTerm: body.academicTerm,
            version: 1,
            status: "DRAFT",
            publishedAt: null,
            createdAt: "2026-12-07T07:05:00.000Z",
          });
          audits.unshift({
            id: `aud-${audits.length + 1}`,
            timetableId: storedDraft.id,
            classId: "cls-csa",
            actorUserId: HOD_USER.id,
            actorName: HOD_USER.fullName,
            action: "TIMETABLE_DRAFT_SAVED",
            summary: `Saved draft v1 (${body.slots.length} slots)`,
            createdAt: "2026-12-07T07:05:00.000Z",
          });
          return Promise.resolve(jsonRes(200, { draft: storedDraft }));
        }
        if (
          url.endsWith("/api/v1/timetables/tt-draft-1/publish") &&
          method === "POST"
        ) {
          storedPublished = {
            ...storedDraft!,
            status: "PUBLISHED",
            publishedAt: "2026-12-07T07:10:00.000Z",
          };
          storedDraft = null;
          versions.splice(0, versions.length, {
            id: storedPublished.id,
            classId: "cls-csa",
            academicTerm: storedPublished.academicTerm,
            version: 1,
            status: "PUBLISHED",
            publishedAt: storedPublished.publishedAt,
            createdAt: "2026-12-07T07:05:00.000Z",
          });
          audits.unshift({
            id: `aud-${audits.length + 1}`,
            timetableId: storedPublished.id,
            classId: "cls-csa",
            actorUserId: HOD_USER.id,
            actorName: HOD_USER.fullName,
            action: "TIMETABLE_PUBLISHED",
            summary: `Published timetable v1 (${storedPublished.academicTerm})`,
            createdAt: "2026-12-07T07:10:00.000Z",
          });
          return Promise.resolve(jsonRes(200, { timetable: storedPublished }));
        }
        if (
          url.includes("/api/v1/timetables/classes/cls-csa") &&
          !url.includes("/audit") &&
          method === "GET"
        ) {
          return Promise.resolve(
            jsonRes(200, { config: storedConfig, timetable: storedPublished }),
          );
        }
        if (url.endsWith("/api/v1/timetables/classes/cls-csa/audit")) {
          return Promise.resolve(jsonRes(200, { audits }));
        }
        return Promise.resolve(jsonRes(200, {}));
      },
    );

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-timetables"));
    await waitFor(() =>
      expect(
        screen.getByTestId("tt-missing-config-banner"),
      ).toBeInTheDocument(),
    );

    // Open and save TimetableConfig
    await user.click(screen.getByTestId("toggle-config-btn"));
    await user.clear(screen.getByTestId("config-cycle-input"));
    await user.type(screen.getByTestId("config-cycle-input"), "5");
    await user.click(screen.getByTestId("save-config-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-success-banner")).toHaveTextContent(
        "5 day orders",
      ),
    );

    // Add multi-period PRACTICAL slot with BOTH faculty members assigned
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

    const spanCell = screen.getByTestId("grid-slot-d1-p1");
    expect(spanCell).toHaveAttribute("colspan", "2");
    expect(spanCell).toHaveTextContent("CS204L");
    expect(spanCell).toHaveTextContent("AR");
    expect(spanCell).toHaveTextContent("PN");

    // First Save Draft returns 409 faculty clash -> must preserve grid slot & highlight clash
    await user.click(screen.getByTestId("save-draft-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-conflict-banner")).toHaveTextContent(
        "already assigned to CS-B P1-P2",
      ),
    );
    expect(screen.getByTestId("grid-slot-d1-p1")).toHaveClass(
      "hc-tt-cell-conflict",
    );
    expect(screen.queryByTestId("timetable-success-banner")).toBeNull();

    // Remove clashing faculty AR, keep PN, and retry Save Draft -> succeeds
    await user.click(screen.getByTestId("edit-slot-d1-p1"));
    await user.click(screen.getByTestId("slot-faculty-fac-1"));
    await user.click(screen.getByTestId("slot-apply-btn"));
    await user.click(screen.getByTestId("save-draft-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("timetable-success-banner")).toHaveTextContent(
        "Draft v1 saved",
      ),
    );

    // Publish saved draft
    await waitFor(() =>
      expect(screen.getByTestId("publish-timetable-btn")).not.toBeDisabled(),
    );
    await user.click(screen.getByTestId("publish-timetable-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-success-banner")).toHaveTextContent(
        "Published timetable v1",
      ),
    );

    // Inspect Audit History
    await user.click(screen.getByTestId("toggle-audit-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("timetable-audit-panel")).toHaveTextContent(
        "TIMETABLE_PUBLISHED",
      ),
    );
    expect(screen.getByTestId("timetable-audit-panel")).toHaveTextContent(
      "Dr. CS HOD",
    );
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

    const fetchMock = vi.fn(
      (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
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
        if (url.endsWith("/api/v1/classes")) {
          return Promise.resolve(jsonRes(200, { classes: [] }));
        }
        if (url.endsWith("/api/v1/users")) {
          return Promise.resolve(jsonRes(200, { users: [] }));
        }
        if (url.endsWith("/api/v1/roles")) {
          return Promise.resolve(jsonRes(200, { roles: [] }));
        }
        if (url.startsWith("/api/v1/calendar") && method === "GET") {
          return Promise.resolve(jsonRes(200, { days: storedDays }));
        }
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
        return Promise.resolve(jsonRes(200, {}));
      },
    );

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-calendar"));
    await waitFor(() =>
      expect(screen.getByTestId("calendar-page")).toBeInTheDocument(),
    );

    // HOD scope select only includes own department (no Campus-wide option, no Electronics)
    const scopeOptions = Array.from(
      screen.getByTestId<HTMLSelectElement>("cal-scope-select").options,
    ).map((o) => o.text);
    expect(scopeOptions).toEqual(["CS — Computer Science"]);

    // Click date cell and save a Holiday -> confirmed banner + grid updates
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

    // Server 403 block must show danger banner and no success banner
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
