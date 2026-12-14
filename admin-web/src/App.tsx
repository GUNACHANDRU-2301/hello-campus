import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { createAdminQueryClient } from "./api/queryClient";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { isWebAdminAuthorized } from "./auth/roleUtils";
import { type AdminSectionKey, AdminShellLayout } from "./components/Layout";
import { ToastProvider } from "./components/ToastProvider";
import { AnnouncementsPage } from "./pages/AnnouncementsPage";
import { CalendarPage } from "./pages/CalendarPage";
import { ClassesPage } from "./pages/ClassesPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DepartmentsPage } from "./pages/DepartmentsPage";
import { EventsPage } from "./pages/EventsPage";
import { ForcePasswordChangePage } from "./pages/ForcePasswordChangePage";
import { LoginPage } from "./pages/LoginPage";
import { MobileOnlyPage } from "./pages/MobileOnlyPage";
import { SubstitutionsPage } from "./pages/SubstitutionsPage";
import { TimetableBuilderPage } from "./pages/TimetableBuilderPage";
import { UsersPage } from "./pages/UsersPage";
import { ThemeProvider } from "./theme/ThemeProvider";

export function AdminAppRouter() {
  const { user, signOut } = useAuth();
  const [section, setSection] = useState<AdminSectionKey>("dashboard");

  if (!user) return <LoginPage />;
  if (!isWebAdminAuthorized(user)) return <MobileOnlyPage />;
  if (user.mustRotatePassword) return <ForcePasswordChangePage />;

  return (
    <AdminShellLayout
      user={user}
      activeSection={section}
      onSelectSection={setSection}
      onSignOut={() => void signOut()}
    >
      {section === "dashboard" ? (
        <DashboardPage onNavigate={setSection} />
      ) : null}
      {section === "departments" ? <DepartmentsPage /> : null}
      {section === "classes" ? <ClassesPage /> : null}
      {section === "timetables" ? <TimetableBuilderPage /> : null}
      {section === "substitutions" ? <SubstitutionsPage /> : null}
      {section === "calendar" ? <CalendarPage /> : null}
      {section === "announcements" ? <AnnouncementsPage /> : null}
      {section === "events" ? <EventsPage /> : null}
      {section === "users" ? <UsersPage /> : null}
    </AdminShellLayout>
  );
}

export function App() {
  const [queryClient] = useState(createAdminQueryClient);

  return (
    <ThemeProvider>
      <ToastProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AdminAppRouter />
          </AuthProvider>
        </QueryClientProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
