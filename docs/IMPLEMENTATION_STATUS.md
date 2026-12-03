# HELLO CAMPUS — Implementation Status

Only items implemented and verified with passing checks/tests are marked complete.

## Completed Phases
- **Phase A — Brand Assets, Tokens & Theme Engine:** Complete
  - Vector-traced brand assets in `/mobile/assets/brand/` and Expo icons/splash/notification assets in `/mobile/assets/`.
  - `<Logo />` component, centralized `/mobile/src/theme` tokens, WCAG AA contrast audit (`auditThemeContrast()`), `ThemeProvider` (`light | dark | system`), and single business-rules config `/mobile/src/config/campusRules.ts` (`dayOrderCycleLength: 6`).
- **Phase B — Component Library & Dev Showcase:** Complete
  - Primitives, Inputs, Surfaces, Feedback States, Domain Components, and `__DEV__`-only `DesignSystemScreen`, tested in both light and dark modes.
- **Phase C — Navigation Shell & Role Gate:** Complete
  - Typed Zustand `sessionStore`, Auth Stack, Student & Faculty Tab Navigators, Admin `"Please use the web portal"` screen, `FloatingPillTabBar`, and `__DEV__`-only `DevRoleSwitcher`.
- **Phase B1 + B2 — Backend Core, Neon PostgreSQL & Auth/RBAC (Verified 2026-12-03):** Complete
  - Modular `/backend` Express + strict TypeScript service (`controller / service / repository / schema / routes`), Zod env validation (`DATABASE_URL` pooled + `DIRECT_URL` direct for Neon `sslmode=require`), Pino structured logging with secret redaction, strict CORS, rate limiting, Helmet, centralized error handling, and `/health` + `/ready` diagnostics.
  - Prisma + PostgreSQL schema (`users`, extensible `roles`, `permissions`, `role_permissions`, scoped `user_roles`, hashed `refresh_tokens`, `auth_audit_logs`), `argon2id` password hashing, JWT access + SHA-256 hashed refresh rotation with token-family replay revocation, `POST /auth/logout` & `/auth/change-password`, anti-spoofing `requireAuth` + RBAC `requirePermissions`/`requireRoles`, Super Admin seed script, and `TEST_DATABASE_URL` DB guard.
  - Verified against real Neon dev & test databases (`2026-12-03`): dev/test `prisma migrate deploy`, Super Admin seed, `npm test` (`9/9` suites, `27/27` tests including `tests/db/auth.db.test.ts`), and live `/health`, `/ready`, `POST /api/v1/auth/login`, and `GET /api/v1/auth/me`.

## Phase D — Screen Implementation (Incremental)
- [x] **1. Splash + Onboarding** (`OnboardingScreen`, 3 slides, skippable, dynamic `CAMPUS_RULES`, light & dark tested)
- [x] **2. Login** (`LoginScreen` + `useLoginForm` wired to `AuthRepository`, validation, password toggle, loading state, `"Server not connected"` error banner, conditional forgot-password)
- [x] **3. Student Home** (`StudentHomeScreen` + `useStudentHomeData` via TanStack Query, dynamic `CAMPUS_RULES`, skeleton/empty/error+retry/offline/pull-to-refresh, `__DEV__`-only sample fixture toggle)
- [x] **4. Faculty Home** (`FacultyHomeScreen` + `useFacultyHomeData` via TanStack Query, today's classes, quick "Mark attendance" CTA, pending submissions, announcements, dynamic `CAMPUS_RULES`, skeleton/empty/error+retry/offline/pull-to-refresh, `__DEV__`-only dynamic sample fixtures)
- [x] **5. Timetable** (`TimetableScreenView` wired to `StudentTimetableScreen` & `FacultyClassesScreen`, backend-driven `TimetableConfig` with temporary `CAMPUS_RULES` defaults, Day/Week toggle, multi-period spans, free slots, multi-faculty initials, empty-safe breaks, current-slot `Live` highlight, skeleton/empty/error+retry/offline/pull-to-refresh, `__DEV__`-only generic sample fixtures excluded from release bundle)
- [x] **6. Attendance** (`StudentAttendanceScreen` + `FacultyAttendanceScreen` wired to `AttendanceRepository` + TanStack Query, Student `AttendanceRing` + `< 75%` warning + icon+label status, Faculty fast roll-call with `"All present"`, 4-state `AttendanceStatusToggle`, unsaved-changes guard + entry preservation on failed submit + double-tap guard + `"Server not connected"` error handling, skeleton/empty/error+retry/offline/pull-to-refresh, `__DEV__`-only generic fixtures excluded from release bundle; pending Expo Go device review)
- [x] **7. Assignments** (`StudentAssignmentsScreen` + `FacultyAssignmentsScreen` wired to `AssignmentRepository` + TanStack Query, Student filter tabs Pending/Submitted/Overdue, detail view with due countdown + `expo-document-picker` attach/submit + `AssignmentCommentThread` supporting `private` & `classWide` visibility without assuming policy, Faculty Create form with validation/`DatePicker`/`Select`/`FilePicker` + Submissions review shell, double-tap guards + no fake submit success, skeleton/empty/error+retry/offline/pull-to-refresh, `__DEV__`-only generic fixtures excluded from release bundle)
- [x] **8. Materials** (`MaterialsScreen` wired to `MaterialRepository` + TanStack Query, recent-first sorting, subject filter chips, search, file-type icons, repository open/download without fake success, Faculty upload shell via `expo-document-picker`, skeleton/empty/filtered-empty/error+retry/offline/pull-to-refresh, `__DEV__`-only generic fixtures excluded from release bundle)
- [x] **9. Announcements + Notifications** (`AnnouncementsScreen` wired to `AnnouncementRepository` + TanStack Query, pinned-first priority/category bulletins, `expo-image` thumbnails + tap-to-zoom carousel + broken-image fallback, strict `https://` event registration links with external domain & credential safety confirmation modal, `Registration closed` expiry handling, `expo-image-picker` + resize/compress up to 5 JPG/PNG/WEBP <= 5 MB images, search + filters, detail view + repository mark-as-read, day-grouped Notifications Center with tap-to-open & mark-all-read, Faculty/Staff create shell; **backend must also validate links & images via a storage abstraction; FCM push requires a custom dev build (`expo-dev-client`), not Expo Go**; `__DEV__`-only generic fixtures with local placeholder images excluded from release bundle)
- [x] **10. Profile + Settings** (`ProfileSettingsScreen` wired to `AuthRepository` + `ProfileRepository` + `ThemeProvider`, read-only session/backend identity with neutral fallback when unauthenticated, Light/Dark/System theme persistence, notification preference repository switches without FCM, app version & about, clear local cache, change password shell, fail-safe logout clearing session/tokens even when backend is unreachable, `__DEV__`-only Design System link; pending Expo Go device review)

## Planned Backend / Authoring Scope — HOD Timetable Management (Manual Entry)
- **Manual Entry Only (No PDF Import):** HOD (`= Department Admin`, **confirmed**) manually enters class timetables slot by slot (subject, single/multiple faculty, slot type, multi-period span, free slots) and configures period times and lunch per class.
- **Backend Enforcement:** Faculty conflict detection, draft/publish states, versioning, and audit log are enforced server-side.
- **Visibility:** **Students and faculty see only PUBLISHED timetables.**
- **Builder UI Status:** Not built yet; **builder UI platform (mobile vs. web) is an Open Question**.

## Open Questions (Pending Confirmation)
- **HOD timetable builder UI platform:** Should the HOD manual timetable entry builder live on **mobile** or **`admin-web`**? (`HOD = Department Admin` role mapping is confirmed; do not build builder UI until decided.)
- **Per-class/department timings:** Real period start/end times and lunch intervals will come from backend `TimetableConfig`; `campusRules.ts` remains a temporary default until class/department configs are configured.
- **5-day cycle rules:** Confirm when a 5-day Day Order cycle applies (vs. 6-day) and whether period timings/breaks differ.
- **Today's Day Order source:** Must come strictly from the backend academic calendar API (`TimetableRepository.getTodayDayOrder()`) — never computed or inferred on the mobile device.
- **Attendance edit window:** Confirm `attendanceEditWindowHours` (currently `24h` post-session) and whether edits lock automatically per department or college-wide.
