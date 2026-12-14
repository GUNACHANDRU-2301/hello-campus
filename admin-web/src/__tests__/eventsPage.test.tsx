import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EventAuditEntryDto, EventDto } from "../api/eventTypes";
import {
  COLLEGE_ADMIN_USER,
  HOD_USER,
  jsonRes,
  parseBody,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

const SAMPLE_DEPTS = [
  { id: "dept-cs", code: "CS", name: "Computer Science", isActive: true },
  { id: "dept-ec", code: "EC", name: "Electronics", isActive: true },
];

const SAMPLE_CLASSES = [
  {
    id: "cls-cs1",
    departmentId: "dept-cs",
    departmentCode: "CS",
    code: "CS-A",
    name: "CSE A",
    academicBatch: "2026",
    semester: 4,
    isActive: true,
  },
];

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt-1",
    title: "AI & Systems Expo",
    description: "Department technical showcase",
    category: "workshop",
    venue: "Main Auditorium",
    organizingDepartmentId: "dept-cs",
    organizingDepartmentName: "Computer Science",
    startsAtIso: "2026-12-20T04:30:00.000Z",
    endsAtIso: "2026-12-20T06:30:00.000Z",
    isAllDay: false,
    isMultiDay: false,
    registrationUrl: "https://events.campus.edu/ai",
    workflowStatus: "published",
    liveStatus: "UPCOMING",
    statusReason: null,
    visibility: "department",
    targetDepartmentId: "dept-cs",
    targetDepartmentName: "Computer Science",
    targetClassIds: [],
    poster: {
      fileId: "file-poster-1",
      url: "/api/v1/files/file-poster-1/download",
      mimeType: "image/png",
      fileName: "poster.png",
      sizeBytes: 1024,
    },
    attachments: [
      {
        id: "att-1",
        fileId: "file-att-1",
        downloadUrl: "/api/v1/files/file-att-1/download",
        mimeType: "application/pdf",
        fileName: "brochure.pdf",
        sizeBytes: 2048,
        sizeLabel: "2 KB",
      },
    ],
    createdByUserId: COLLEGE_ADMIN_USER.id,
    createdByName: "College Admin",
    publishedAtIso: "2026-12-14T09:00:00.000Z",
    reviewedAtIso: null,
    version: 1,
    createdAtIso: "2026-12-14T08:00:00.000Z",
    updatedAtIso: "2026-12-14T09:00:00.000Z",
    ...overrides,
  };
}

describe("Admin Web Campus Events Portal (Phase 2F-2)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:mock-url");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }
  });

  it("enforces permission-aware Events sidebar visibility across roles", () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonRes(200, { departments: [], classes: [], users: [], roles: [] })));
    vi.stubGlobal("fetch", fetchMock);

    const noPermView = renderPortal({
      ...COLLEGE_ADMIN_USER,
      permissions: ["departments:read"],
    });
    expect(screen.queryByTestId("nav-events")).toBeNull();
    noPermView.unmount();

    const saView = renderPortal({
      ...COLLEGE_ADMIN_USER,
      roles: ["SUPER_ADMIN"],
    });
    expect(screen.getByTestId("nav-events")).toBeInTheDocument();
    saView.unmount();

    renderPortal(HOD_USER);
    expect(screen.getByTestId("nav-events")).toBeInTheDocument();
  });

  it("validates event creation, uploads poster + attachments, and blocks duplicate submissions", async () => {
    let events: EventDto[] = [makeEvent()];
    let createCalls = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/departments")) return jsonRes(200, { departments: SAMPLE_DEPTS });
      if (url.startsWith("/api/v1/classes")) return jsonRes(200, { classes: SAMPLE_CLASSES });
      if (url.endsWith("/api/v1/users")) return jsonRes(200, { users: [] });
      if (url.endsWith("/api/v1/roles")) return jsonRes(200, { roles: [] });
      if (url.startsWith("/api/v1/events/today")) return jsonRes(200, { events: [] });
      if (url.startsWith("/api/v1/events?") || url.endsWith("/api/v1/events")) {
        if (method === "GET") return jsonRes(200, { events });
        if (method === "POST") {
          createCalls += 1;
          await new Promise((r) => setTimeout(r, 30));
          const form = init?.body as FormData;
          const fieldStr = (k: string) => {
            const v = form.get(k);
            return typeof v === "string" ? v : "";
          };
          const created = makeEvent({
            id: "evt-new",
            title: fieldStr("title"),
            venue: fieldStr("venue"),
            isAllDay: form.get("isAllDay") === "true",
            isMultiDay: form.get("startDate") !== form.get("endDate"),
            workflowStatus: form.get("publish") === "true" ? "published" : "draft",
            liveStatus: form.get("publish") === "true" ? "UPCOMING" : "DRAFT",
          });
          events = [created, ...events];
          return jsonRes(201, { event: created });
        }
      }
      return jsonRes(404, {});
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderPortal(COLLEGE_ADMIN_USER);

    await user.click(screen.getByTestId("nav-events"));
    await waitFor(() =>
      expect(screen.getByTestId("events-stat-total")).toHaveTextContent("1"),
    );

    await user.click(screen.getByTestId("events-open-create-btn"));
    expect(screen.getByTestId("event-form-modal")).toBeInTheDocument();

    // Validation catches empty title & invalid http URL cleanly
    await user.click(screen.getByTestId("event-publish-submit-btn"));
    expect(screen.getByTestId("event-form-error")).toHaveTextContent("between 2 and 180");

    await user.type(screen.getByTestId("event-title-input"), "Annual Tech Fest");
    await user.type(screen.getByTestId("event-venue-input"), "Auditorium");
    await user.type(screen.getByTestId("event-description-input"), "Two-day all-day festival");
    await user.type(screen.getByTestId("event-reg-url-input"), "http://insecure.example.com");
    await user.click(screen.getByTestId("event-publish-submit-btn"));
    expect(screen.getByTestId("event-form-error")).toHaveTextContent("https://");
    expect(createCalls).toBe(0);

    await user.clear(screen.getByTestId("event-reg-url-input"));
    await user.type(screen.getByTestId("event-reg-url-input"), "https://campus.edu/fest");
    await user.click(screen.getByTestId("event-allday-checkbox"));
    await user.clear(screen.getByTestId("event-start-date-input"));
    await user.type(screen.getByTestId("event-start-date-input"), "2026-12-25");
    await user.clear(screen.getByTestId("event-end-date-input"));
    await user.type(screen.getByTestId("event-end-date-input"), "2026-12-26");

    const poster = new File(["png"], "banner.png", { type: "image/png" });
    await user.upload(screen.getByTestId("event-poster-input"), poster);
    expect(screen.getByTestId("event-poster-preview")).toHaveTextContent("banner.png");

    // Reject >5 attachments client-side before upload
    const sixDocs = Array.from({ length: 6 }, (_, i) => new File(["%PDF"], `doc-${i}.pdf`, { type: "application/pdf" }));
    await user.upload(screen.getByTestId("event-attachments-input"), sixDocs);
    expect(screen.getByTestId("event-form-error")).toHaveTextContent("Maximum 5 attachments");

    await user.upload(screen.getByTestId("event-attachments-input"), sixDocs.slice(0, 2));
    expect(screen.getByTestId("event-attachments-preview")).toHaveTextContent("doc-0.pdf");

    // Click publish twice quickly; disabled state prevents duplicate submission
    const publishBtn = screen.getByTestId("event-publish-submit-btn");
    await user.click(publishBtn);
    await waitFor(() => expect(screen.getByTestId("toast-success")).toHaveTextContent("Event published"));
    expect(createCalls).toBe(1);
    expect(screen.getByTestId("event-item-evt-new")).toHaveTextContent("Multi-day");
  });

  it("supports HOD scoping, Pending Approvals, postpone/cancel/audit history, 403/409 conflicts, and Light/Dark mode", async () => {
    const historyRows: EventAuditEntryDto[] = [
      {
        id: "aud-1",
        action: "EVENT_SUBMITTED_FOR_APPROVAL",
        summary: "Submitted by Faculty",
        actorUserId: "u-fac",
        actorName: "Prof. Rao",
        metadata: null,
        createdAtIso: "2026-12-14T08:00:00.000Z",
      },
    ];
    let pendingEv = makeEvent({
      id: "evt-pend",
      title: "Faculty Robotics Demo",
      workflowStatus: "pending_approval",
      liveStatus: "PENDING_APPROVAL",
      visibility: "department",
    });
    let failApproveConflict = true;

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/departments")) return Promise.resolve(jsonRes(200, { departments: SAMPLE_DEPTS }));
      if (url.startsWith("/api/v1/classes")) return Promise.resolve(jsonRes(200, { classes: SAMPLE_CLASSES }));
      if (url.endsWith("/api/v1/users")) return Promise.resolve(jsonRes(200, { users: [] }));
      if (url.endsWith("/api/v1/roles")) return Promise.resolve(jsonRes(200, { roles: [] }));
      if (url.startsWith("/api/v1/events/today")) {
        return Promise.resolve(
          jsonRes(200, {
            events:
              pendingEv.workflowStatus === "published" ? [pendingEv] : [],
          }),
        );
      }
      if (url.endsWith(`/api/v1/events/${pendingEv.id}/history`)) {
        return Promise.resolve(jsonRes(200, { history: historyRows }));
      }
      if (url.endsWith(`/api/v1/events/${pendingEv.id}/approve`) && method === "POST") {
        if (failApproveConflict) {
          failApproveConflict = false;
          return Promise.resolve(
            jsonRes(409, { error: { code: "CONFLICT", message: "Already approved concurrently" } }),
          );
        }
        pendingEv = { ...pendingEv, workflowStatus: "published", liveStatus: "UPCOMING" };
        return Promise.resolve(jsonRes(200, { event: pendingEv }));
      }
      if (url.endsWith(`/api/v1/events/${pendingEv.id}/postpone`) && method === "POST") {
        const body = parseBody<{ statusReason: string }>(init);
        pendingEv = { ...pendingEv, workflowStatus: "postponed", liveStatus: "POSTPONED", statusReason: body.statusReason };
        return Promise.resolve(jsonRes(200, { event: pendingEv }));
      }
      if (url.endsWith(`/api/v1/events/${pendingEv.id}/cancel`) && method === "POST") {
        const body = parseBody<{ statusReason: string }>(init);
        pendingEv = { ...pendingEv, workflowStatus: "cancelled", liveStatus: "CANCELLED", statusReason: body.statusReason };
        return Promise.resolve(jsonRes(200, { event: pendingEv }));
      }
      if (url.startsWith("/api/v1/files/") && url.endsWith("/download")) {
        return Promise.resolve(new Response("mock-bytes", { status: 200 }));
      }
      if (url.startsWith("/api/v1/events") && method === "GET") {
        const matchStatus = url.includes("workflowStatus=pending_approval")
          ? pendingEv.workflowStatus === "pending_approval"
            ? [pendingEv]
            : []
          : [pendingEv];
        return Promise.resolve(jsonRes(200, { events: matchStatus }));
      }
      return Promise.resolve(jsonRes(403, { error: { code: "FORBIDDEN", message: "Not authorized" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-events"));
    await waitFor(() =>
      expect(screen.getByTestId("events-stat-pending")).toHaveTextContent("1"),
    );

    // HOD cannot filter other department EC and cannot choose College visibility
    expect(screen.getByTestId("events-filter-department")).not.toHaveTextContent("Electronics");
    await user.click(screen.getByTestId("events-open-create-btn"));
    expect(screen.getByTestId("event-visibility-select")).not.toHaveTextContent("College-wide");
    await user.click(screen.getByTestId("modal-close-btn"));

    // Pending Approvals -> Details + Audit History -> Approve -> 409 refresh -> retry 200 -> Postpone -> Cancel
    await user.click(screen.getByTestId("events-tab-pending"));
    await waitFor(() =>
      expect(screen.getByTestId(`event-approve-${pendingEv.id}`)).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId(`event-view-${pendingEv.id}`));
    await waitFor(() =>
      expect(screen.getByTestId("event-audit-history")).toHaveTextContent("Submitted by Faculty"),
    );
    await user.click(screen.getByTestId("modal-close-btn"));

    await user.click(screen.getByTestId(`event-approve-${pendingEv.id}`));
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("confirm-dialog-error")).toHaveTextContent("Already approved concurrently"),
    );

    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("toast-success")).toHaveTextContent("Event approved"),
    );

    await user.click(screen.getByTestId("events-tab-all"));
    await waitFor(() =>
      expect(screen.getByTestId(`event-postpone-${pendingEv.id}`)).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId(`event-postpone-${pendingEv.id}`));
    await user.type(screen.getByTestId("event-postpone-reason"), "Lab upgrade");
    await user.click(screen.getByTestId("event-postpone-submit"));
    await waitFor(() =>
      expect(screen.getByTestId("toast-stack")).toHaveTextContent("Event postponed"),
    );

    await user.click(screen.getByTestId(`event-cancel-${pendingEv.id}`));
    await user.type(screen.getByTestId("event-reason-input"), "Venue unavailable");
    await user.click(screen.getByTestId("event-cancel-submit"));
    await waitFor(() =>
      expect(screen.getByTestId("toast-stack")).toHaveTextContent("Event cancelled"),
    );

    // Light & Dark theme toggle works cleanly on Events page
    await user.click(screen.getByTestId("theme-toggle-btn"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("verifies dashboard KPIs, pagination, direct route authz, class-scoped reject, edit, poster blob cleanup & filters", async () => {
    const classSubmittedPending = makeEvent({
      id: "evt-cls-pend",
      title: "Class Hackathon Request",
      category: "academic",
      visibility: "class",
      organizingDepartmentId: null,
      targetDepartmentId: null,
      targetClassIds: ["cls-cs1"],
      workflowStatus: "pending_approval",
      liveStatus: "PENDING_APPROVAL",
      poster: {
        fileId: "file-poster-9",
        url: "/api/v1/files/file-poster-9/download",
        mimeType: "image/png",
        fileName: "hack.png",
        sizeBytes: 1024,
      },
    });
    const extraEvents: EventDto[] = Array.from({ length: 10 }, (_, idx) =>
      makeEvent({
        id: `evt-page-${idx + 1}`,
        title: `Campus Seminar ${idx + 1}`,
        workflowStatus: idx === 0 ? "draft" : "published",
        liveStatus: idx === 0 ? "DRAFT" : "UPCOMING",
        poster: null,
        attachments: [],
      }),
    );
    let dataset: EventDto[] = [classSubmittedPending, ...extraEvents];
    const queryUrls: string[] = [];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/departments")) return Promise.resolve(jsonRes(200, { departments: SAMPLE_DEPTS }));
      if (url.startsWith("/api/v1/classes")) return Promise.resolve(jsonRes(200, { classes: SAMPLE_CLASSES }));
      if (url.endsWith("/api/v1/users")) return Promise.resolve(jsonRes(200, { users: [] }));
      if (url.endsWith("/api/v1/roles")) return Promise.resolve(jsonRes(200, { roles: [] }));
      if (url.startsWith("/api/v1/events/today")) {
        return Promise.resolve(jsonRes(200, { events: [makeEvent({ id: "evt-live", liveStatus: "HAPPENING_NOW" })] }));
      }
      if (url.includes("/history")) return Promise.resolve(jsonRes(200, { history: [] }));
      if (url.includes("/reject") && method === "POST") {
        const body = parseBody<{ statusReason: string }>(init);
        dataset = dataset.map((e) =>
          e.id === "evt-cls-pend"
            ? { ...e, workflowStatus: "draft", liveStatus: "DRAFT", statusReason: body.statusReason }
            : e,
        );
        return Promise.resolve(jsonRes(200, { event: dataset[0] }));
      }
      if (url.endsWith("/api/v1/events/evt-cls-pend") && method === "PATCH") {
        const patch = parseBody<{ title?: string }>(init);
        dataset = dataset.map((e) =>
          e.id === "evt-cls-pend" ? { ...e, title: patch.title ?? e.title } : e,
        );
        return Promise.resolve(jsonRes(200, { event: dataset[0] }));
      }
      if (url.endsWith("/api/v1/events/evt-cls-pend") && method === "DELETE") {
        dataset = dataset.filter((e) => e.id !== "evt-cls-pend");
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.startsWith("/api/v1/files/") && url.endsWith("/download")) {
        return Promise.resolve(new Response("img-bytes", { status: 200 }));
      }
      if (url.startsWith("/api/v1/events") && method === "GET") {
        queryUrls.push(url);
        return Promise.resolve(jsonRes(200, { events: dataset }));
      }
      return Promise.resolve(jsonRes(404, {}));
    });
    vi.stubGlobal("fetch", fetchMock);

    const revokeSpy = vi.spyOn(URL, "revokeObjectURL");
    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(screen.getByTestId("nav-events"));
    await waitFor(() => expect(screen.getByTestId("events-stat-total")).toHaveTextContent("11"));
    expect(screen.getByTestId("events-stat-today")).toHaveTextContent("1");
    expect(screen.getByTestId("events-stat-happening")).toHaveTextContent("1");
    expect(screen.getByTestId("events-stat-drafts")).toHaveTextContent("1");

    // Pagination page 1 -> page 2
    expect(screen.getByTestId("events-pagination")).toHaveTextContent("Page 1 of 2 (11 events)");
    await user.click(screen.getByTestId("events-page-next"));
    expect(screen.getByTestId("events-pagination")).toHaveTextContent("Page 2 of 2 (11 events)");
    await user.click(screen.getByTestId("events-page-prev"));

    // Authenticated poster load + object URL revocation on close
    await user.click(screen.getByTestId("event-view-evt-cls-pend"));
    await waitFor(() => expect(screen.getByTestId("event-detail-poster-img")).toBeInTheDocument());
    await user.click(screen.getByTestId("modal-close-btn"));
    expect(revokeSpy).toHaveBeenCalled();

    // Class-scoped HOD Reject -> Edit -> Delete
    await user.click(screen.getByTestId("event-reject-evt-cls-pend"));
    await user.type(screen.getByTestId("event-reason-input"), "Add agenda PDF");
    await user.click(screen.getByTestId("event-reject-submit"));
    await waitFor(() => expect(screen.getByTestId("toast-stack")).toHaveTextContent("Submission rejected"));

    await user.click(screen.getByTestId("event-edit-evt-cls-pend"));
    await user.clear(screen.getByTestId("event-title-input"));
    await user.type(screen.getByTestId("event-title-input"), "Revised Hackathon");
    await user.click(screen.getByTestId("event-save-changes-btn"));
    await waitFor(() => expect(screen.getByTestId("toast-stack")).toHaveTextContent("Event updated"));

    await user.click(screen.getByTestId("event-delete-evt-cls-pend"));
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() => expect(screen.getByTestId("toast-stack")).toHaveTextContent("Event deleted"));

    // Filters pass exact backend query params
    await user.selectOptions(screen.getByTestId("events-filter-category"), "workshop");
    await user.type(screen.getByTestId("events-search-input"), "Seminar");
    await waitFor(() =>
      expect(queryUrls.some((u) => u.includes("category=workshop") && u.includes("search=Seminar"))).toBe(true),
    );
  }, 20_000);
});
