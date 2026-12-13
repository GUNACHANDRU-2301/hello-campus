import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AnnouncementDto } from "../api/announcementTypes";
import {
  COLLEGE_ADMIN_USER,
  HOD_USER,
  jsonRes,
  parseBody,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

describe("Admin Web Announcements Page (HOD & Campus Admin)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("scopes HOD audience & class checkboxes, previews attachments, requires 2xx, and supports edit/delete", async () => {
    const items: AnnouncementDto[] = [];
    let failCreate = true;

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/departments")) {
        return Promise.resolve(
          jsonRes(200, {
            departments: [
              { id: "dept-cs", code: "CS", name: "Computer Science", isActive: true },
              { id: "dept-ec", code: "EC", name: "Electronics", isActive: true },
            ],
          }),
        );
      }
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
      if (url.startsWith("/api/v1/announcements") && method === "GET") {
        return Promise.resolve(jsonRes(200, { announcements: [...items] }));
      }
      if (url.endsWith("/api/v1/announcements") && method === "POST") {
        if (failCreate) {
          return Promise.resolve(
            jsonRes(403, { error: { code: "FORBIDDEN", message: "Department scope mismatch" } }),
          );
        }
        const form = init?.body as FormData;
        const fieldStr = (k: string) => {
          const val = form.get(k);
          return typeof val === "string" ? val : "";
        };
        const created: AnnouncementDto = {
          id: "ann-1",
          title: fieldStr("title"),
          body: fieldStr("body"),
          category: "exam",
          priority: "important",
          audience: "class",
          targetClassId: "cls-cs1",
          targetClassIds: ["cls-cs1"],
          targetDepartmentId: null,
          isPinned: true,
          isUnread: false,
          publishedAtIso: "2026-12-13T09:00:00.000Z",
          editedAtIso: null,
          isEdited: false,
          eventTitle: fieldStr("eventTitle"),
          registrationUrl: fieldStr("registrationUrl"),
          eventStartIso: fieldStr("eventStartIso"),
          authorUserId: HOD_USER.id,
          authorName: HOD_USER.fullName,
          images: [],
          attachments: [
            {
              id: "att-1",
              fileId: "file-1",
              downloadUrl: "/api/v1/files/file-1/download",
              mimeType: "application/pdf",
              fileName: "rules.pdf",
              sizeBytes: 2048,
              sizeLabel: "2 KB",
            },
          ],
        };
        items.unshift(created);
        return Promise.resolve(jsonRes(201, { announcement: created }));
      }
      if (url.endsWith("/api/v1/announcements/ann-1") && method === "PATCH") {
        const patch = parseBody<{ title: string }>(init);
        items[0] = { ...items[0]!, title: patch.title, isEdited: true, editedAtIso: "2026-12-13T10:00:00.000Z" };
        return Promise.resolve(jsonRes(200, { announcement: items[0] }));
      }
      if (url.endsWith("/api/v1/announcements/ann-1") && method === "DELETE") {
        items.pop();
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(jsonRes(200, {}));
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderPortal(HOD_USER);

    await user.click(await screen.findByTestId("nav-announcements"));
    await screen.findByTestId("ann-empty-banner");
    await user.click(screen.getByTestId("ann-open-create-btn"));

    const audienceSelect = screen.getByTestId("ann-audience-select");
    expect(audienceSelect).not.toHaveTextContent(/Campus-wide/i);

    await user.selectOptions(audienceSelect, "class");
    expect(screen.getByTestId("ann-class-chk-CS-A")).toBeInTheDocument();
    expect(screen.queryByTestId("ann-class-chk-EC-A")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("ann-class-chk-CS-A"));

    await user.type(screen.getByTestId("ann-title-input"), "Midterm Lab Schedule");
    await user.type(screen.getByTestId("ann-body-input"), "Download the attached PDF schedule.");
    await user.selectOptions(screen.getByTestId("ann-category-select"), "exam");
    await user.selectOptions(screen.getByTestId("ann-priority-select"), "important");
    await user.click(screen.getByTestId("ann-pinned-checkbox"));

    const file = new File(["%PDF-1.7"], "rules.pdf", { type: "application/pdf" });
    await user.upload(screen.getByTestId("ann-attachments-input"), file);
    expect(screen.getByTestId("ann-attachments-preview")).toHaveTextContent("rules.pdf (8 B)");

    await user.type(screen.getByTestId("ann-event-date"), "2026-12-20");
    expect(screen.getByTestId("ann-event-start-time-period")).toBeInTheDocument();

    // Backend 403 does not fake success or close modal
    await user.click(screen.getByTestId("ann-submit-btn"));
    expect(await screen.findByTestId("ann-form-error")).toHaveTextContent("Department scope mismatch");

    failCreate = false;
    await user.click(screen.getByTestId("ann-submit-btn"));
    await waitFor(() => expect(screen.getByTestId("announcement-card-ann-1")).toBeInTheDocument());
    expect(screen.getByTestId("ann-download-file-1")).toHaveTextContent("rules.pdf (2 KB)");

    await user.click(screen.getByTestId("ann-edit-ann-1"));
    const editTitle = screen.getByTestId("ann-title-input");
    await user.clear(editTitle);
    await user.type(editTitle, "Updated Lab Schedule");
    await user.click(screen.getByTestId("ann-submit-btn"));
    await waitFor(() => expect(screen.getByText("Updated Lab Schedule")).toBeInTheDocument());

    await user.click(screen.getByTestId("ann-delete-ann-1"));
    await user.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() => expect(screen.getByTestId("ann-empty-banner")).toBeInTheDocument());
  });

  it("allows College Admin to publish campus-wide announcements", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(jsonRes(200, { announcements: [], departments: [], classes: [] }))),
    );
    const user = userEvent.setup();
    renderPortal(COLLEGE_ADMIN_USER);

    await user.click(await screen.findByTestId("nav-announcements"));
    await user.click(screen.getByTestId("ann-open-create-btn"));
    expect(screen.getByTestId("ann-audience-select")).toHaveTextContent(/Campus-wide/i);
  });
});
