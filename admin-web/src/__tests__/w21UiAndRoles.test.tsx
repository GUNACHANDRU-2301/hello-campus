import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DataTable, type DataTableColumn } from "../components/DataTable";
import {
  COLLEGE_ADMIN_USER,
  HOD_USER,
  jsonRes,
  renderPortal,
  urlFromInput,
} from "../test/portalFixtures";

interface RowItem {
  readonly id: string;
  readonly code: string;
  readonly label: string;
}

const ITEM_COLS: readonly DataTableColumn<RowItem>[] = [
  {
    key: "code",
    label: "Code",
    sortValue: (r) => r.code,
    render: (r) => r.code,
  },
  {
    key: "label",
    label: "Label",
    sortValue: (r) => r.label,
    render: (r) => r.label,
  },
];

describe("Step W2.1 DataTable, Partial-Failure Dashboard & Role UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("supports DataTable search, sorting, pagination, row actions, skeleton and empty states", async () => {
    const actionSpy = vi.fn<(id: string) => void>();
    const { rerender } = render(
      <DataTable
        testId="sample-dt"
        rows={[]}
        columns={ITEM_COLS}
        getRowKey={(r) => r.id}
        isLoading
      />,
    );
    expect(screen.getByTestId("sample-dt-skeleton")).toBeInTheDocument();

    const rows: RowItem[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `id-${idx + 1}`,
      code: `C${String(10 - idx).padStart(2, "0")}`,
      label: `Cohort ${idx + 1}`,
    }));
    rerender(
      <DataTable
        testId="sample-dt"
        rows={rows}
        columns={ITEM_COLS}
        getRowKey={(r) => r.id}
        getSearchText={(r) => `${r.code} ${r.label}`}
        rowActions={(row) => [
          { label: "Inspect", onClick: () => actionSpy(row.id) },
        ]}
      />,
    );

    const user = userEvent.setup();
    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();
    await user.click(screen.getByTestId("datatable-next"));
    expect(screen.getByText(/Page 2 of 2/)).toBeInTheDocument();

    await user.click(screen.getByTestId("sort-code"));
    expect(screen.getByText("C01")).toBeInTheDocument();

    await user.type(screen.getByTestId("sample-dt-search"), "C02");
    expect(screen.getByText("Cohort 9")).toBeInTheDocument();
    await user.click(screen.getByTestId("row-actions-id-9"));
    await user.click(screen.getByRole("menuitem", { name: "Inspect" }));
    expect(actionSpy).toHaveBeenCalledWith("id-9");

    await user.type(screen.getByTestId("sample-dt-search"), "ZZZ_NONE");
    expect(screen.getByTestId("sample-dt-empty")).toBeInTheDocument();
  }, 15_000);

  it("names failing dashboard metric and recovers on Retry without hiding healthy counts", async () => {
    let failUsers = true;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = urlFromInput(input);
      if (url.endsWith("/api/v1/departments")) {
        return Promise.resolve(
          jsonRes(200, {
            departments: [{ id: "d1", code: "CS", name: "CS", isActive: true }],
          }),
        );
      }
      if (url.includes("/api/v1/classes")) {
        return Promise.resolve(jsonRes(200, { classes: [] }));
      }
      if (url.endsWith("/api/v1/roles")) {
        return Promise.resolve(jsonRes(200, { roles: [] }));
      }
      if (url.includes("/api/v1/users")) {
        if (failUsers) {
          return Promise.resolve(
            jsonRes(500, {
              error: { code: "INTERNAL_ERROR", message: "Users timeout" },
            }),
          );
        }
        return Promise.resolve(
          jsonRes(200, {
            users: [
              {
                id: "u1",
                email: "a@b.c",
                fullName: "Ada",
                isActive: true,
                roles: ["FACULTY"],
              },
            ],
          }),
        );
      }
      return Promise.resolve(jsonRes(404, {}));
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderPortal(COLLEGE_ADMIN_USER);

    await waitFor(() =>
      expect(screen.getByTestId("dashboard-error")).toHaveTextContent(
        "Failed to load: Users",
      ),
    );
    expect(
      screen.getByTestId("stat-card-departments-departments"),
    ).toHaveTextContent("1");

    failUsers = false;
    await user.click(screen.getByTestId("dashboard-retry-btn"));
    await waitFor(() =>
      expect(screen.queryByTestId("dashboard-error")).toBeNull(),
    );
    expect(screen.getByTestId("stat-card-users-provisioned")).toHaveTextContent(
      "0 students · 1 faculty",
    );
  });

  it("hides class creation/deactivation from HOD and shows confirm dialog + 2xx toast for Admin", async () => {
    const classList = [
      {
        id: "cls-1",
        departmentId: "dept-cs",
        departmentCode: "CS",
        code: "CS-A",
        name: "Section A",
        academicBatch: "2026",
        semester: 1,
        isActive: true,
      },
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlFromInput(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/v1/departments"))
        return Promise.resolve(
          jsonRes(200, {
            departments: [
              { id: "dept-cs", code: "CS", name: "CS", isActive: true },
            ],
          }),
        );
      if (url.includes("/api/v1/classes") && method === "GET")
        return Promise.resolve(jsonRes(200, { classes: classList }));
      if (url.endsWith("/api/v1/classes/cls-1") && method === "PATCH") {
        classList[0] = { ...classList[0]!, isActive: false };
        return Promise.resolve(jsonRes(200, { class: classList[0] }));
      }
      if (url.includes("/api/v1/users"))
        return Promise.resolve(jsonRes(200, { users: [] }));
      if (url.endsWith("/api/v1/roles"))
        return Promise.resolve(jsonRes(200, { roles: [] }));
      return Promise.resolve(jsonRes(404, {}));
    });

    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    // Even if HOD had a stale classes:write claim, UI keeps classes read-only
    const spoofedHod = {
      ...HOD_USER,
      permissions: [...HOD_USER.permissions, "classes:write"],
    };
    const hodView = renderPortal(spoofedHod);
    await user.click(screen.getByTestId("nav-classes"));
    await waitFor(() =>
      expect(screen.getByTestId("classes-hod-note")).toHaveTextContent(
        "Classes are managed by the College Admin",
      ),
    );
    expect(screen.queryByTestId("class-open-create-btn")).toBeNull();
    expect(screen.queryByTestId("row-actions-cls-1")).toBeNull();
    hodView.unmount();

    // College Admin: collapsible sidebar, breadcrumbs, ConfirmDialog, and 2xx toast
    renderPortal(COLLEGE_ADMIN_USER);
    await user.click(screen.getByTestId("collapse-sidebar-btn"));
    expect(screen.getByTestId("admin-sidebar")).toHaveAttribute(
      "data-collapsed",
      "true",
    );
    await user.click(screen.getByTestId("nav-classes"));
    expect(screen.getByTestId("topbar-breadcrumbs")).toHaveTextContent(
      "Hello CampusClasses",
    );
    await user.click(screen.getByTestId("row-actions-cls-1"));
    await user.click(screen.getByRole("menuitem", { name: "Deactivate" }));
    expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    await user.click(screen.getByTestId("confirm-dialog-confirm"));

    await waitFor(() =>
      expect(screen.getByTestId("toast-success")).toHaveTextContent("Inactive"),
    );
  });
});
