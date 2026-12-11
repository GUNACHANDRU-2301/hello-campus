# Hello Campus — Pre-Launch Security Review

Audited directly against [`app.ts`](../backend/src/app.ts), [`appRoutes.ts`](../backend/src/appRoutes.ts), [`authMiddleware.ts`](../backend/src/middleware/authMiddleware.ts), [`corsConfig.ts`](../backend/src/middleware/corsConfig.ts), [`rateLimiter.ts`](../backend/src/middleware/rateLimiter.ts), and all 14 router modules under `backend/src/modules/*/*.routes.ts`.

---

## 1. Global Middleware & Production Safeguards

| Control | Implementation | Verification |
| :--- | :--- | :--- |
| Security Headers | `helmet()` mounted globally in `app.ts` | Verified `x-content-type-options: nosniff`, `x-frame-options: SAMEORIGIN` (`security.hardening.api.test.ts`). |
| Strict CORS Allowlist | `corsConfig.ts` checks `ALLOWED` set; disallowed `Origin` returns `403`. Prod env requires exact `https://` origins (no `*`). Native mobile clients (no `Origin`) permitted. | Tested in `health.api.test.ts`, `env.test.ts`, `security.hardening.api.test.ts`. |
| Rate Limiting | `globalLimiter` (`300`/15m default, `/health` skipped); `authLimiter` (`15`/15m default) on `/auth/login`, `/auth/refresh`, `/auth/change-password`. | Verified `429 TOO_MANY_REQUESTS` + `/health` exemption (`security.hardening.api.test.ts`). |
| Password Rotation Lock | `authMiddleware.ts` rejects all protected endpoints with `403 PASSWORD_CHANGE_REQUIRED` while `mustRotatePassword=true`, permitting only `POST /auth/change-password`, `GET /auth/me`, `POST /auth/logout`. | Verified across all routers (`security.hardening.api.test.ts`, `auth.api.test.ts`). |
| Secret & Env Hygiene | `env.ts` blocks weak/placeholder JWT secrets, matching access/refresh secrets, non-https CORS or R2 endpoints when `NODE_ENV=production`. `logger.ts` redacts auth headers, tokens, passwords, `temporaryPassword`, `generatedPasswords`, DOB. | `env.test.ts`, `logger.ts`. |
| Production Seed Guards | `seedDevGuard.ts` + `seedDevSampleData()` refuse `NODE_ENV=production` or prod-like host/DB names; `seed.ts` refuses missing env vars and blocks `@campus.edu` or weak/placeholder passwords in `NODE_ENV=production`. | `seedDevGuard.test.ts`. |

---

## 2. Complete Backend Endpoint Inventory

Every authenticated route requires a valid Bearer JWT verified against DB `isActive` and `tokenVersion` via `authMiddleware`. Unless marked `Public`, unauthenticated callers receive `401`. All endpoints sit behind `globalLimiter` (`Skip: GET /health`); `/auth/login`, `/auth/refresh`, `/auth/change-password` also apply `authLimiter`.

### Health & Auth

| Method + Path | Auth | Permission | Scope / Ownership Check | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET /health` | Public | None | Public liveness payload only (no secrets/DB URI) | Exempt (`skip`) |
| `GET /ready` | Public | None | PostgreSQL ping (`status` + `database` boolean) | Global |
| `POST /api/v1/auth/login` | Public | None | Identifier lookup; `isActive` check; 5-attempt DB lockout (`429`) | Global + Auth |
| `POST /api/v1/auth/refresh` | Public | Refresh token | SHA-256 token lookup, replay family revocation, `isActive` check | Global + Auth |
| `POST /api/v1/auth/logout` | JWT (`me`/rotation OK) | Auth only | Own `actorUserId`; revokes target token family or all own tokens | Global |
| `POST /api/v1/auth/change-password` | JWT (`me`/rotation OK) | Auth only | Own `actorUserId`; rejects DOB/current password; bumps `tokenVersion` & revokes all refresh tokens | Global + Auth |
| `GET /api/v1/auth/me` | JWT (`me`/rotation OK) | Auth only | Own `actorUserId` derived from DB only | Global |

### Roles (`/api/v1/roles`)

| Method + Path | Auth | Permission | Scope / Ownership Check | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/roles` | JWT | `roles:read` | Admin/HOD roles only (`STUDENT`/`FACULTY` -> `403`) | Global |
| `POST /api/v1/roles` | JWT | `roles:write` | `SUPER_ADMIN` only | Global |
| `POST /api/v1/roles/assign` | JWT | `roles:assign` | Target existing roles inspected: only `SUPER_ADMIN` manages admin-role holders (`SUPER_ADMIN`, `COLLEGE_ADMIN`, `DEPARTMENT_ADMIN`, `isWebOnly`) or assigns admin roles (`403`) | Global |

### Departments & Classes (`/api/v1/departments`, `/api/v1/classes`)

| Method + Path | Auth | Permission | Scope / Ownership Check | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/departments` | JWT | `departments:read` | Campus Admin all; HOD own dept IDs only | Global |
| `GET /api/v1/departments/:id` | JWT | `departments:read` | `assertDepartmentScope` (Campus Admin all; HOD own dept only) | Global |
| `POST /api/v1/departments` | JWT | `departments:write` | `isCampusAdmin` only (`DEPARTMENT_ADMIN` -> `403`) | Global |
| `PATCH /api/v1/departments/:id` | JWT | `departments:write` | `isCampusAdmin` only (`DEPARTMENT_ADMIN` -> `403`) | Global |
| `DELETE /api/v1/departments/:id` | JWT | `departments:write` | `isCampusAdmin` only (`403` HOD); blocks with `409` if referenced; writes `AuthAuditLog` | Global |
| `GET /api/v1/classes` | JWT | `classes:read` | Campus Admin all; HOD own dept only (`403` for other `departmentId`) | Global |
| `GET /api/v1/classes/:id` | JWT | `classes:read` | `assertDepartmentScope` via `cls.departmentId` | Global |
| `POST /api/v1/classes` | JWT | `classes:write` | `isCampusAdmin` only (`DEPARTMENT_ADMIN` -> `403`) | Global |
| `PATCH /api/v1/classes/:id` | JWT | `classes:write` | `isCampusAdmin` only (`DEPARTMENT_ADMIN` -> `403`) | Global |
| `DELETE /api/v1/classes/:id` | JWT | `classes:write` | `isCampusAdmin` only (`403` HOD); blocks with `409` if referenced; writes `AuthAuditLog` | Global |

### Users, CSV Import & Lifecycle Actions (`/api/v1/users`)

| Method + Path | Auth | Permission | Scope / Ownership Check | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/users` | JWT | `users:read` | Campus Admin all; HOD own dept users only (`403` for other `departmentId`) | Global |
| `POST /api/v1/users` | JWT | `users:write` | `SUPER_ADMIN` only by `SUPER_ADMIN`; HOD restricted to `STUDENT`/`FACULTY` in own dept | Global |
| `GET /api/v1/users/import/template` | JWT | `users:write` | Admin/HOD (`STUDENT`/`FACULTY` -> `403`); formula-safe CSV | Global |
| `POST /api/v1/users/import/preview` | JWT | `users:write` | 2 MB / 1000 rows cap; HOD blocked (`403`) if any row targets foreign dept | Global |
| `POST /api/v1/users/import/commit` | JWT | `users:write` | Atomic transaction `createMany`; HOD blocked (`403`) on foreign dept | Global |
| `POST /api/v1/users/:userId/unlock` | JWT | `users:write` | `assertCanManageTargetUser` (HOD own dept non-admins; admin targets `SUPER_ADMIN` only) | Global |
| `POST /api/v1/users/:userId/reset-password` | JWT | `users:write` | `assertCanManageTargetUser` + no self-reset; revokes refresh tokens | Global |
| `POST /api/v1/users/:userId/deactivate` | JWT | `users:write` | `assertCanManageTargetUser` + no self-deactivate; revokes refresh tokens | Global |
| `POST /api/v1/users/:userId/reactivate` | JWT | `users:write` | `assertCanManageTargetUser` (HOD own dept non-admins; admin targets `SUPER_ADMIN` only) | Global |

### Calendar & Timetables (`/api/v1/calendar`, `/api/v1/timetables`)

| Method + Path | Auth | Permission | Scope / Ownership Check | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/calendar/today` | JWT | `calendar:read` | Resolves caller's own dept override or `CAMPUS` | Global |
| `GET /api/v1/calendar` | JWT | `calendar:read` | Campus Admin all; HOD own dept + `CAMPUS`; Student own dept + `CAMPUS` | Global |
| `PUT /api/v1/calendar` | JWT | `calendar:write` | Campus Admin (`CAMPUS`/any dept); HOD own `departmentId` only | Global |
| `GET /api/v1/timetables/me` | JWT | `timetable:read_published` | Student own class `PUBLISHED`; Faculty own `PUBLISHED` slots | Global |
| `GET /api/v1/timetables/classes/:classId` | JWT | `timetable:read_published` | `assertClassReadScope` (`PUBLISHED` only; Student own class; Faculty taught class) | Global |
| `GET /api/v1/timetables/classes/:classId/config` | JWT | `timetable:read_published` | `assertClassReadScope` | Global |
| `PUT /api/v1/timetables/classes/:classId/config` | JWT | `timetable:manage` | `assertHodWriteScope` (HOD own dept ONLY; `SUPER_ADMIN`/`COLLEGE_ADMIN` -> `403`) | Global |
| `GET /api/v1/timetables/classes/:classId/draft` | JWT | `timetable:read_all` or `timetable:manage` | `assertDepartmentScope` (Campus Admin + own-dept HOD; Student/Faculty -> `403`) | Global |
| `PUT /api/v1/timetables/classes/:classId/draft` | JWT | `timetable:manage` | `assertHodWriteScope` (HOD own dept ONLY; `SUPER_ADMIN`/`COLLEGE_ADMIN` -> `403`) | Global |
| `POST /api/v1/timetables/:timetableId/publish` | JWT | `timetable:manage` | `assertHodWriteScope` (HOD own dept ONLY; `SUPER_ADMIN`/`COLLEGE_ADMIN` -> `403`) | Global |
| `GET /api/v1/timetables/classes/:classId/versions` | JWT | `timetable:read_all` or `timetable:manage` | `assertDepartmentScope` (Campus Admin + own-dept HOD) | Global |
| `GET /api/v1/timetables/classes/:classId/audit` | JWT | `timetable:read_all` or `timetable:manage` | `assertDepartmentScope` (Campus Admin + own-dept HOD) | Global |

### Attendance, Files, Assignments & Materials

| Method + Path | Auth | Permission | Scope / Ownership Check | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/attendance/me/summary` | JWT | `attendance:read_own` | Strict `actor.id` student lookup (`403` for non-students) | Global |
| `GET /api/v1/attendance/today-sessions` | JWT | `attendance:mark` | Strict caller `faculty.id` `PUBLISHED` non-holiday slots | Global |
| `GET /api/v1/attendance/slots/:slotId/roster` | JWT | `attendance:mark` or `attendance:correct` | `PUBLISHED` slot; assigned faculty OR own-dept HOD/Campus Admin (`attendance:correct`) | Global |
| `POST /api/v1/attendance/slots/:slotId/submit` | JWT | `attendance:mark` or `attendance:correct` | Slot ownership + 24h edit lock (`ATTENDANCE_HOD_CORRECTION` scoped to dept) | Global |
| `GET /api/v1/attendance/classes/:classId/audit` | JWT | `attendance:correct` | `assertDepartmentScope` via `cls.departmentId` | Global |
| `GET /api/v1/files/:fileId/download` | JWT | `file:download` | Submission (own student / course faculty / dept HOD / Campus Admin), class brief/material (class student / author faculty), announcement image (audience + non-deleted), or uploader | Global |
| `GET /api/v1/assignments` | JWT | `assignment:read` | Student own class + own submission; Faculty own assignments; HOD own dept | Global |
| `GET /api/v1/assignments/pending-reviews` | JWT | `assignment:write` | Strict caller `faculty.id` | Global |
| `POST /api/v1/assignments` | JWT | `assignment:write` | Must hold Faculty profile teaching target course/class on `PUBLISHED` timetable | Global |
| `POST /api/v1/assignments/:assignmentId/submit` | JWT | `assignment:submit` | Enrolled `student.classId === assignment.classId`; enforces late/resubmit flags | Global |
| `GET /api/v1/assignments/:assignmentId/submissions` | JWT | `assignment:write` | `assertFacultyOwnsAssignmentScope` (author faculty, dept HOD, or Campus Admin) | Global |
| `GET /api/v1/assignments/:assignmentId/comments` | JWT | `assignment:read` | Student isolated to own `student.id` thread (`403` on other `studentId`); Faculty owns course | Global |
| `POST /api/v1/assignments/:assignmentId/comments` | JWT | `assignment:read` | Student isolated to own thread; Faculty owns course + target student in class | Global |
| `GET /api/v1/materials` | JWT | `material:read` | Student own class; Faculty own materials; HOD own dept; Campus Admin all | Global |
| `POST /api/v1/materials` | JWT | `material:write` | Faculty profile teaching target course/class on `PUBLISHED` timetable | Global |

### Announcements & Notifications (`/api/v1/announcements`, `/api/v1/notifications`)

| Method + Path | Auth | Permission | Scope / Ownership Check | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/announcements` | JWT | `announcement:read` | Non-deleted, published (except author/Campus Admin), DB-scoped audience | Global |
| `GET /api/v1/announcements/:announcementId` | JWT | `announcement:read` | `hasAnnouncementReadVisibility` + soft-delete (`404`) | Global |
| `POST /api/v1/announcements` | JWT | `announcement:write_class\|department\|college` | `all`: Campus Admin only; `department`: Campus Admin/own HOD; `class`: own HOD / taught class faculty | Global |
| `PATCH /api/v1/announcements/:announcementId` | JWT | Any announcement write perm | `assertCanModifyAnnouncement` (Campus Admin, own-dept HOD, or faculty author) | Global |
| `DELETE /api/v1/announcements/:announcementId` | JWT | Any announcement write perm | `assertCanModifyAnnouncement` (soft-delete hides item & attachment images) | Global |
| `POST /api/v1/announcements/:announcementId/read` | JWT | `announcement:read` | `hasAnnouncementReadVisibility` + `actor.id` read receipt | Global |
| `GET /api/v1/notifications` | JWT | `notification:read` | Strict `recipientUserId = actor.id` own-only cursor pagination | Global |
| `POST /api/v1/notifications/read-all` | JWT | `notification:read` | Updates `recipientUserId = actor.id` only | Global |
| `POST /api/v1/notifications/:notificationId/read` | JWT | `notification:read` | `existing.userId === actor.id` (`403` for other users) | Global |

---

## 3. Gaps Flagged & Fixed During Audit

1. **Programmatic `seedDevSampleData()` lacked internal prod guard:** `seedDev.ts` guarded `main()` CLI execution, but an imported caller of `seedDevSampleData()` bypassed `assertSafeDevSeedEnvironment()`. Added `assertSafeDevSeedEnvironment(process.env.NODE_ENV, process.env.DATABASE_URL)` at entry of `seedDevSampleData()` (`seedDev.ts`).
2. **`seed:super-admin` production credential hardening:** Added `assertValidSuperAdminSeedInput()` inside `seed.ts` rejecting `@campus.edu` demo domains, placeholder strings, or low-complexity passwords when `NODE_ENV=production`.
3. **Structured logger redaction for W3 temp passwords:** Added `*.temporaryPassword` and `*.generatedPasswords` to `REDACT_PATHS` in `logger.ts`.
4. **`POST /api/v1/roles/assign` target-role admin protection:** Updated `roles.repository.ts` (`getTargetUserRoles`) and `roles.service.ts` (`assignRole`) to load the target user's current roles and `isWebOnly` flag before mutating assignments. Non-`SUPER_ADMIN` callers (including `COLLEGE_ADMIN` and `DEPARTMENT_ADMIN`) receive `403` when targeting any user holding `SUPER_ADMIN`, `COLLEGE_ADMIN`, `DEPARTMENT_ADMIN`, or any `isWebOnly` admin role, or when assigning an admin role (`roles.policy.test.ts`, `roles.hardening.api.test.ts`, `roles.db.test.ts`).

---

## 4. Accepted / Open Items

1. **No HTTP audit-log viewer endpoint (`GET /api/v1/audit-logs`):** User lifecycle actions write persistent records to `auth_audit_logs` in PostgreSQL, and `audit:read` exists in `SYSTEM_PERMISSIONS`, but no public/admin HTTP read endpoint exposes `auth_audit_logs` yet. Accepted for pilot launch (DB-level audit inspection available; future read endpoint tracked post-pilot).
2. **Strict faculty author scoping on `learningMaterial` and `assignmentBrief` file downloads:** `GET /api/v1/files/:fileId/download` currently allows class students and the authoring faculty member (`facultyId === caller.faculty.id`) while returning `403` to other faculty members (`security.hardening.api.test.ts`). Accepted as deliberate strict isolation; co-teaching faculty sharing can be added explicitly if requested.
