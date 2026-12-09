# HELLO CAMPUS — Backend API Documentation (Phase B1–B3)

Base URL (local dev): `http://localhost:4000` (for Expo Go on a physical phone, set `EXPO_PUBLIC_API_BASE_URL=http://<YOUR_LAPTOP_LAN_IP>:4000` in `mobile/.env`).  
JSON error envelope returned by centralized error middleware on all `4xx`/`5xx` failures:

```json
{
  "error": {
    "code": "VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | PASSWORD_CHANGE_REQUIRED | NOT_FOUND | CONFLICT | TOO_MANY_REQUESTS | INTERNAL_ERROR",
    "message": "Human-safe summary",
    "requestId": "uuid",
    "details": [{ "field": "optional.path", "message": "Specific failure" }]
  }
}
```

All authenticated routes require `Authorization: Bearer <accessToken>`. Server-side auth **always ignores** client-sent `role`, `userId`, or `X-User-*` headers and derives authorization strictly from PostgreSQL user/role records.

---

## 1. Health & Diagnostics (Phase B1)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | None | Liveness probe (`200 OK` `{ status: "ok", uptimeSeconds, environment }`). |
| `GET` | `/ready` | None | Readiness probe pinging PostgreSQL (`200 ready` or `503 degraded`). |

---

## 2. Auth & Session Lifecycle (Phase B2)

Rate-limited via `authLimiter` with per-account database lockout (5 failed attempts lock for 15 minutes with `429 TOO_MANY_REQUESTS`). Refresh tokens are high-entropy opaque secrets stored strictly as **SHA-256 hashes** (`refresh_tokens.token_hash`). While `user.mustRotatePassword` is `true`, every authenticated endpoint except `POST /api/v1/auth/change-password`, `GET /api/v1/auth/me`, and `POST /api/v1/auth/logout` returns `403 PASSWORD_CHANGE_REQUIRED`.

| Method | Path | Auth / Permission | Request / Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public (`authLimiter`) | `{ identifier, password, deviceLabel? }` (`email` alias supported) -> resolves by email if `@` is present, else register number / staff ID (case-insensitive) -> `{ accessToken, refreshToken, tokenType, expiresIn, user }`. Returns generic `401 Invalid credentials` on mismatch. |
| `POST` | `/api/v1/auth/refresh` | Public (`authLimiter`) | `{ refreshToken, deviceLabel? }` -> atomic token rotation in same `familyId`. Replay of rotated/revoked token revokes the entire `familyId` (`401`). |
| `POST` | `/api/v1/auth/logout` | `requireAuth` (rotation-exempt) | `{ refreshToken?, allDevices? }` -> revokes current token family or all user sessions. |
| `POST` | `/api/v1/auth/change-password` | `requireAuth` (`authLimiter`, rotation-exempt) | `{ currentPassword, newPassword }` -> enforces complexity (`>= 8` chars with upper/lower/digit), rejects current password and student DOB patterns, hashes via Argon2id, clears `mustRotatePassword`, bumps `tokenVersion`, revokes all refresh families. |
| `GET` | `/api/v1/auth/me` | `requireAuth` (rotation-exempt) | Returns DB-current user identity, active `roles`, `permissions`, `mustRotatePassword`, and scoped `assignments`. |

---

## 3. Extensible Roles & RBAC (Phase B2)

| Method | Path | Permission | Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/roles` | `roles:read` | Lists system + custom roles (`STUDENT`/`FACULTY` -> `403`). |
| `POST` | `/api/v1/roles` | `roles:write` (`SUPER_ADMIN`) | `{ code, displayName, description?, isWebOnly, permissionCodes }` -> adds new role without schema enum changes. |
| `POST` | `/api/v1/roles/assign` | `roles:assign` | `{ targetUserId, roleCode, scopeType, scopeId }` -> upserts scoped assignment (`assignedByUserId` from JWT user). Only `SUPER_ADMIN` can assign `SUPER_ADMIN` (`403` for `COLLEGE_ADMIN`). |

---

## 4. Academic Structure & Provisioning (Phase B3)

No self-signup exists; accounts are provisioned solely by authorized admins/HODs.

### Departments (`/api/v1/departments`)
- `GET /api/v1/departments` (`departments:read`) — Campus admins see all; `DEPARTMENT_ADMIN` (HOD) sees own assigned departments only.
- `GET /api/v1/departments/:id` (`departments:read`) — Department-scoped (`403` for HOD outside own department).
- `POST /api/v1/departments` (`departments:write` — Campus/Super Admin) — `{ code, name }`.
- `PATCH /api/v1/departments/:id` (`departments:write`) — `{ name?, isActive? }`.

### Classes (`/api/v1/classes`)
- `GET /api/v1/classes?departmentId=` (`classes:read`) — Campus admins see all; HOD restricted strictly to own department (`403` when querying another `departmentId`).
- `GET /api/v1/classes/:id` (`classes:read`) — Department-scoped (`403` for HOD outside own department).
- `POST /api/v1/classes` (`classes:write`, Campus/Super Admin only) — `{ departmentId, code, name, academicBatch, semester }`. `DEPARTMENT_ADMIN` (HOD) is blocked with `403` even for their own department.
- `PATCH /api/v1/classes/:id` (`classes:write`, Campus/Super Admin only) — `{ name?, academicBatch?, semester?, isActive? }`. `DEPARTMENT_ADMIN` (HOD) is blocked with `403`.

### Admin / HOD User Provisioning, Bulk CSV Import & Lifecycle Actions (`/api/v1/users`)
- `GET /api/v1/users?departmentId=` (`users:read`) — Campus admins see all; HOD sees only users tied to own department. Returns `mustRotatePassword`, `failedLoginAttempts`, `lockedUntil`, and scoped `assignments`.
- `POST /api/v1/users` (`users:write`):
  - `accountType: "STUDENT"`: requires `rollNumber` (normalized uppercase, globally unique across students and faculty), `dateOfBirth` (`YYYY-MM-DD`, stored on `students.date_of_birth` and used to derive initial Argon2id password `DDMMYYYY`, never stored/logged in plain text), `departmentId`, `classId` (must belong to `departmentId`). Sets `mustRotatePassword: true`. One student = one department + one class.
  - `accountType: "FACULTY"`: requires `staffId` (normalized uppercase, globally unique across students and faculty), admin/HOD-supplied strong temporary `password`, `initials`, `designation?`, `departmentIds[]` (1+ departments). Sets `mustRotatePassword: true`.
  - `accountType: "DEPARTMENT_ADMIN"`: requires `departmentId` and strong temporary `password`.
  - `accountType: "COLLEGE_ADMIN" | "SUPER_ADMIN"`: requires strong temporary `password`.
  - **Anti-escalation:** HOD may ONLY create `STUDENT` or `FACULTY` inside own department (`403` for higher roles or other departments). `COLLEGE_ADMIN` cannot create `SUPER_ADMIN` (`403`).
- `GET /api/v1/users/import/template?accountType=STUDENT|FACULTY` (`users:write`) — Downloads RFC-4180 CSV template with formula-injection neutralization (`text/csv`).
- `POST /api/v1/users/import/preview` (`users:write`, multipart `file` max 2 MB, max 1000 rows, + `accountType`) — Dry-run validates CSV injection prefixes, email/identifier uniqueness across CSV and DB (`users`, `students`, `faculty`), student DOB (`DDMMYYYY` or `YYYY-MM-DD`), department/class existence, and HOD own-department scope (`403` if any row targets another department), returning per-row errors without DB writes.
- `POST /api/v1/users/import/commit` (`users:write`, multipart `file` + `accountType`) — Re-validates atomically, hashes initial passwords via Argon2id outside DB lock, commits all users/role assignments/profiles in one `prisma.$transaction` with batched `createMany` + `USER_BULK_IMPORTED` audit row, and returns one-time auto-generated faculty temporary passwords (never stored or logged in plain text).
- `POST /api/v1/users/:userId/unlock` (`users:write`) — Resets `failedLoginAttempts` and `lockedUntil` and records `USER_UNLOCKED` audit log.
- `POST /api/v1/users/:userId/reset-password` (`users:write`) — Body `{ temporaryPassword? }` (auto-generates strong password if blank), hashes with Argon2id, sets `mustRotatePassword: true`, increments `tokenVersion`, revokes all active refresh tokens, and records `USER_PASSWORD_RESET` audit log (never logging plaintext password).
- `POST /api/v1/users/:userId/deactivate` / `POST /api/v1/users/:userId/reactivate` (`users:write`) — Toggles `isActive` (`deactivate` also increments `tokenVersion` and revokes refresh tokens; blocks self-deactivation) and writes `USER_DEACTIVATED` / `USER_REACTIVATED` audit log.
- **Lifecycle Scope & Admin Protection:** HOD (`DEPARTMENT_ADMIN`) may manage students and single-department faculty strictly within own department (`403` otherwise); only `SUPER_ADMIN` may unlock, reset password, deactivate, or reactivate administrator accounts (`DEPARTMENT_ADMIN`, `COLLEGE_ADMIN`, `SUPER_ADMIN`, or custom web-only roles).

---

## 5. Academic Day-Order Calendar (`/api/v1/calendar`)

- `GET /api/v1/calendar/today?date=YYYY-MM-DD` (`calendar:read`) — Resolves department override first, then campus date (`CAMPUS`). Student/HOD scoped to own department.
- `GET /api/v1/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD&departmentId=` (`calendar:read`) — Lists date entries within caller scope.
- `PUT /api/v1/calendar` (`calendar:write`) — `{ date, departmentId?, dayOrder?, isHoliday, holidayReason? }`. HOD must specify own `departmentId` (`403` for campus-wide or foreign department).

---

## 6. Class TimetableConfig, Manual Draft/Publish & Audits (`/api/v1/timetables`)

**Strict Visibility Rules:**
- **Students:** Receive ONLY `PUBLISHED` timetables for their own enrolled `classId` (`403` for other classes or drafts/audit endpoints).
- **Faculty:** `GET /api/v1/timetables/me` derives personal slots across all classes/departments strictly from **`PUBLISHED`** class slots (`DRAFT` versions are never returned).

| Method | Path | Permission / Scope | Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/timetables/me` | `timetable:read_published` | Student -> own class `config` + `PUBLISHED` `timetable`. Faculty -> derived `facultySlots[]` from all `PUBLISHED` classes. |
| `GET` | `/api/v1/timetables/classes/:classId` | `timetable:read_published` | Returns `config` + `PUBLISHED` timetable only (`STUDENT` locked to own class; `FACULTY` allowed if teaching a published slot in class). |
| `GET` | `/api/v1/timetables/classes/:classId/config` | `timetable:read_published` | Returns per-class `TimetableConfig` (period times, lunch breaks, day-order cycle length). |
| `PUT` | `/api/v1/timetables/classes/:classId/config` | `timetable:manage` (**HOD own dept ONLY**) | `{ dayOrderCycleLength, periodsPerDay, periods[], breaks[] }` (`24h HH:mm`, supports `1–12` periods) -> upserts config (period errors identify exact period, e.g. `"Period 4: start must be before end"`) + writes `TIMETABLE_CONFIG_UPDATED` audit row (`SUPER_ADMIN`/`COLLEGE_ADMIN` -> `403`). |
| `GET` | `/api/v1/timetables/classes/:classId/draft` | `timetable:read_all` or `timetable:manage` | Returns current `DRAFT` version (`SUPER_ADMIN`/`COLLEGE_ADMIN` all classes; HOD own dept only; `STUDENT`/`FACULTY` -> `403`). |
| `PUT` | `/api/v1/timetables/classes/:classId/draft` | `timetable:manage` (**HOD own dept ONLY**) | `{ academicTerm, slots[] }` (empty cells permitted; subject `courseTitle` required, legacy `courseCode` optional & ignored, `facultyIds[]`) -> validates bounds against `TimetableConfig`, intra-class overlaps, `FREE` slot faculty exclusion, and **cross-class faculty period-span conflicts** (`409` on overlap) -> saves `DRAFT` + audit row (`SUPER_ADMIN`/`COLLEGE_ADMIN` -> `403`). |
| `POST` | `/api/v1/timetables/:timetableId/publish` | `timetable:manage` (**HOD own dept ONLY**) | Re-checks cross-class faculty conflicts (`409` on conflict), archives prior `PUBLISHED` version for `(classId, academicTerm)`, promotes target to `PUBLISHED`, logs `TIMETABLE_PUBLISHED` (`SUPER_ADMIN`/`COLLEGE_ADMIN` -> `403`). |
| `GET` | `/api/v1/timetables/classes/:classId/versions` | `timetable:read_all` or `timetable:manage` | Lists saved draft/published/archived versions & `academicTerm` values (`SUPER_ADMIN`/`COLLEGE_ADMIN` all classes; HOD own dept only). |
| `GET` | `/api/v1/timetables/classes/:classId/audit` | `timetable:read_all` or `timetable:manage` | Returns chronological timetable config/draft/publish audit log entries including HOD `actorName` (`SUPER_ADMIN`/`COLLEGE_ADMIN` all classes; HOD own dept only). |

---

## 7. Attendance Sessions, Student Summary & Audits (`/api/v1/attendance`)

**Attendance Rules & Enforcements:**
- **Student Isolation:** `GET /api/v1/attendance/me/summary` resolves caller identity strictly from `req.authUser.id` (`attendance:read_own`). Students receive `403` on all faculty/HOD attendance endpoints. `PRESENT`, `LATE`, and `ON_DUTY` count toward attended classes; `thresholdPercent` comes from backend `ATTENDANCE_RULES` (`75`).
- **Faculty Slot Ownership:** Faculty (`attendance:mark`) can view rosters and mark attendance **only for their own assigned slots on `PUBLISHED` timetables** (`403` for other faculty slots or `FREE`/unpublished slots).
- **24-Hour Edit Window & HOD Corrections:** On initial session creation, `editable_until = submitted_at + 24h` (and is never extended on subsequent edits). Faculty edits after `editable_until` are blocked with `403`; HOD (`DEPARTMENT_ADMIN` own dept) or Campus Admin (`attendance:correct`) may submit corrections with a mandatory audit entry.
- **Atomic Bulk Submit & Duplicate Protection:** `POST /slots/:slotId/submit` persists `attendance_sessions`, upserts all student `attendance_records`, and writes `attendance_audit_logs` inside a single `prisma.$transaction`, protected by `UNIQUE(timetable_slot_id, session_date)`.

| Method | Path | Permission / Scope | Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/attendance/me/summary` | `attendance:read_own` | Student -> `{ overallPercentage, totalAttended, totalConducted, thresholdPercent, subjects[] }`. |
| `GET` | `/api/v1/attendance/today-sessions?date=YYYY-MM-DD` | `attendance:mark` | Faculty -> `{ date, dayOrder, sessions[] }` listing faculty's non-holiday `PUBLISHED` teaching slots for that date's Day Order. |
| `GET` | `/api/v1/attendance/slots/:slotId/roster?date=YYYY-MM-DD` | `attendance:mark` (own slot) or `attendance:correct` (HOD own dept / Admin) | Returns enrolled class students with saved status (defaulting unmarked rows to `'present'`), `isSubmitted`, `isEditable`, and `editableUntilIso`. |
| `POST` | `/api/v1/attendance/slots/:slotId/submit` | `attendance:mark` (own slot within 24h) or `attendance:correct` (HOD own dept / Admin) | `{ date?, reason?, records: [{ studentId, status }] }` -> validates class enrollment & holiday calendar, saves session + records + audit atomically (`ATTENDANCE_MARKED`, `ATTENDANCE_UPDATED`, or `ATTENDANCE_HOD_CORRECTION`). |
| `GET` | `/api/v1/attendance/classes/:classId/audit` | `attendance:correct` (HOD own dept / Admin) | Returns attendance mark/update/HOD correction audit logs for the class. |

---

## 8. Assignments, Single Submissions & Private 1:1 Threads (`/api/v1/assignments`)

**Authorization & Policy Rules:**
- **Faculty Creation & Ownership:** Faculty (`assignment:write`) may create assignments and inspect submissions/comments **only for classes & courses they teach on `PUBLISHED` timetables** (`403` for other faculty assignments or foreign courses).
- **One Submission Per Student (`UNIQUE(assignment_id, student_id)`):** Students (`assignment:submit`) submit only to their own enrolled `classId`. Resubmission is governed per assignment by `allowResubmission` (`403` when `false`; replaces attachment & removes superseded disk blob when `true`). Late status (`isLate`) is computed against `dueAt` (`allowLateSubmission: false` rejects `403` past due).
- **Private 1:1 Comment Threads:** `assignment_comments` always binds `thread_student_id` (`visibility: 'private'`). Students can read/post ONLY in their own thread (`403` if querying another `studentId`).

| Method | Path | Permission / Scope | Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/assignments` | `assignment:read` | Student -> enrolled class tasks with own submission status (`pending \| submitted \| graded \| overdue`). Faculty -> own authored assignments. |
| `GET` | `/api/v1/assignments/pending-reviews` | `assignment:write` | Faculty -> ungraded student submissions across own assignments. |
| `POST` | `/api/v1/assignments` | `assignment:write` | Multipart or JSON `{ title, description, dueAtIso, classOrCourseCode, allowResubmission?, allowLateSubmission?, file? }` -> creates assignment + optional brief `StoredFile` + `ASSIGNMENT_CREATED` audit row in `$transaction`. |
| `POST` | `/api/v1/assignments/:assignmentId/submit` | `assignment:submit` | Multipart required `file` -> validates magic bytes & size, upserts single submission + `ASSIGNMENT_SUBMITTED` / `ASSIGNMENT_RESUBMITTED` audit row atomically. |
| `GET` | `/api/v1/assignments/:assignmentId/submissions` | `assignment:write` (owner / HOD / Admin) | Returns enrolled class roster merged with submission statuses, `isLate`, and authorized download URLs. |
| `GET` | `/api/v1/assignments/:assignmentId/comments?studentId=` | `assignment:read` | Student -> own private thread (`403` on foreign `studentId`). Faculty -> own assignment comments (optionally filtered by `studentId`). |
| `POST` | `/api/v1/assignments/:assignmentId/comments` | `assignment:read` | Posts private 1:1 comment + `ASSIGNMENT_COMMENT_POSTED` audit row (`studentId` enforced for student caller). |

---

## 9. Learning Materials & Authorized File Storage (`/api/v1/materials`, `/api/v1/files`)

**Storage & Security Rules:**
- Uploaded payloads go through a `StorageProvider` abstraction (`localDiskStorage` under `UPLOAD_DIR`, gitignored) with **magic-byte content sniffing**, strict extension/header match checks (disguised binaries, scripts, HTML/SVG, and magic-byte mismatches rejected `400`), byte caps (`MAX_UPLOAD_BYTES`, oversized rejected `413`), and path-sanitized filenames.
- **No public URLs:** All downloads require `Authorization: Bearer <token>` at `GET /api/v1/files/:fileId/download` with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. Materials and brief files allow only students enrolled in that `classId`, owning faculty, own-dept HOD, or Campus Admin; submission files allow only the submitting student, owning faculty, own-dept HOD, or Campus Admin.

| Method | Path | Permission / Scope | Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/materials?courseCode=` | `material:read` | Student -> enrolled class materials (newest first). Faculty -> own uploaded materials. |
| `POST` | `/api/v1/materials` | `material:write` | Multipart `{ title, courseCode, classId?, file }` -> validates faculty published teaching target + magic bytes -> saves `StoredFile`, `LearningMaterial`, and `MATERIAL_UPLOADED` audit atomically. |
| `GET` | `/api/v1/files/:fileId/download` | `file:download` + resource scope | Streams authorized file blob privately (`401` unauthenticated, `403` unauthorized). |

---

## 10. Announcements & Authorized Poster Images (`/api/v1/announcements`)

**Creation, Read Visibility & Media Rules:**
- **Creation Permissions:** `announcement:write_class` (Faculty: assigned published classes only), `announcement:write_department` (HOD: own department or class in own department), `announcement:write_college` (College Admin / Super Admin: college-wide). Client-supplied user/department IDs are never trusted.
- **Read Visibility:** Excludes soft-deleted rows (`404` on detail/image download). Student: published own class + own dept + college-wide; Faculty: assigned published classes + own depts + college-wide + own authored; HOD: own dept + classes in own dept + college-wide; College/Super Admin: all non-deleted (including unpublished).
- **Images & Links:** Max `3` images per announcement, max `5 MB` each, verified via JPG/PNG/WebP magic-byte signatures and safe header pixel bounds (`1..8000` px, `<= 25 MP`); HTML/SVG/PDF/extension spoofs rejected `400`. `registrationUrl` allows `https://` only with no embedded credentials (`400` otherwise).
- **Edited Indicator & Soft-Delete:** `PATCH` updates `editedAt` (`isEdited: true`) only when fields actually change; `DELETE` sets `deletedAt`/`deletedByUserId` while retaining audit logs.

| Method | Path | Permission / Scope | Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/announcements` | `announcement:read` | Filters: `category`, `priority`, `unreadOnly`, `pinnedOnly`, `search`. Pinned first, then `publishedAt` desc. |
| `GET` | `/api/v1/announcements/:announcementId` | `announcement:read` + visibility | Returns announcement detail with authorized image URLs (`/api/v1/files/:fileId/download`). |
| `POST` | `/api/v1/announcements` | `announcement:write_*` + scope | Multipart (`images` up to 3, `imageAltTexts`) or JSON -> validates scope, media, `https://`, event times; writes `ANNOUNCEMENT_CREATED`. |
| `PATCH` | `/api/v1/announcements/:announcementId` | Author / dept HOD / Campus Admin | Minimal diff update; sets `editedAt` + writes `ANNOUNCEMENT_UPDATED` only on real change. |
| `DELETE` | `/api/v1/announcements/:announcementId` | Author / dept HOD / Campus Admin | Soft-deletes announcement (`204`), blocks reads/image downloads (`404`), logs `ANNOUNCEMENT_SOFT_DELETED`. |
| `POST` | `/api/v1/announcements/:announcementId/read` | `announcement:read` + visibility | Idempotent per-user read receipt (`AnnouncementRead`, `204`). |

---

## 11. In-App Notifications (`/api/v1/notifications`) — Step 4b

**Authorization, Pagination & Transactional Event Hooks:**
- **Strict Ownership:** Users with `notification:read` can inspect and mark read **only their own notifications** (`403` when attempting to mark another user's notification read; `404` when missing).
- **In-Transaction Event Hooks (No FCM Yet):** Batched `notification.createMany({ skipDuplicates: true })` calls run inside the originating PostgreSQL `$transaction` on:
  - **Announcement Published** (`CLASS` / `DEPARTMENT` / `ALL`, excluding author; skipped for future scheduled announcements)
  - **Assignment Created** (enrolled class students; `notifyAssignmentGradedTx` helper ready for future grading flow)
  - **Attendance Marked / Updated** (students in the session)
  - **Timetable Published** (class students and assigned faculty)
- User opt-outs in `notification_preferences` (`announcements`, `assignments`, `timetable_and_attendance`) are checked in one batched query per transaction. FCM push delivery remains unwired until Batch 5.

| Method | Path | Permission / Scope | Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications?limit=&offset=&cursor=&unreadOnly=` | `notification:read` (own only) | Returns `{ notifications[], unreadCount, nextCursor }` newest first. |
| `POST` | `/api/v1/notifications/:notificationId/read` | `notification:read` (owner only) | Marks own notification read (`isUnread: false`, `204`; `403` cross-user). |
| `POST` | `/api/v1/notifications/read-all` | `notification:read` (own only) | Bulk-marks caller's unread notifications read -> `{ updatedCount }`. |
