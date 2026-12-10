import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminAppRouter } from "../App";
import { createAdminQueryClient } from "../api/queryClient";
import { AuthProvider } from "../auth/AuthContext";
import { ADMIN_LEGAL_URLS } from "../config/legalUrls";
import { HOD_USER, jsonRes } from "../test/portalFixtures";
import { ThemeProvider } from "../theme/ThemeProvider";

describe("Admin Web Privacy Policy & Account Deletion Links", () => {
  it("renders HTTPS Privacy Policy & Account Deletion links on LoginPage and signed-in layout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          jsonRes(200, { classes: [], departments: [], users: [] }),
        ),
      ),
    );
    const client = createAdminQueryClient();
    const { unmount } = render(
      <ThemeProvider>
        <QueryClientProvider client={client}>
          <AuthProvider initialUser={null}>
            <AdminAppRouter />
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );

    expect(screen.getByTestId("login-privacy-link")).toHaveAttribute(
      "href",
      ADMIN_LEGAL_URLS.privacyPolicy,
    );
    expect(screen.getByTestId("login-delete-account-link")).toHaveAttribute(
      "href",
      ADMIN_LEGAL_URLS.deleteAccount,
    );
    unmount();

    render(
      <ThemeProvider>
        <QueryClientProvider client={client}>
          <AuthProvider initialUser={HOD_USER}>
            <AdminAppRouter />
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("admin-shell")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("admin-privacy-link")).toHaveAttribute(
      "href",
      ADMIN_LEGAL_URLS.privacyPolicy,
    );
    expect(screen.getByTestId("admin-delete-account-link")).toHaveAttribute(
      "href",
      ADMIN_LEGAL_URLS.deleteAccount,
    );
  });
});
