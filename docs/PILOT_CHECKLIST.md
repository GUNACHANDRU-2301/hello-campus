# Hello Campus — Pilot Launch Verification Checklist

Run every check end-to-end against staging/pilot URLs before onboarding students and faculty. Never use `seed:dev` or `@campus.edu` demo accounts in production (`NODE_ENV=production`).

---

## 1. Environment & Infrastructure Readiness

- [ ] `NODE_ENV=production` passes startup checks (32+ char unique `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, exact `https://` `CORS_ORIGINS`, `TRUST_PROXY=1`).
- [ ] `GET /health` returns `200 ok`; `GET /ready` returns `200 {"status":"ready","database":"up"}` without exposing DB hostnames or secrets.
- [ ] R2 object storage configured (`STORAGE_PROVIDER=r2`) or persistent local storage verified; private downloads require valid JWT (`GET /api/v1/files/:id/download`).
- [ ] Automated `pg_dump` backup tested with restore verification drill (`docs/BACKUP_RESTORE.md`).
- [ ] Production Super Admin seeded cleanly via `npm run seed:super-admin` (never `seed:dev`).

---

## 2. Super Admin Flow (`/admin-web`)

- [ ] Sign in using Super Admin credentials -> forced **"Set a new password"** screen triggers on first login (`mustRotatePassword=true`).
- [ ] While rotation is pending, direct API calls to `/users` or `/departments` return `403 PASSWORD_CHANGE_REQUIRED`; after rotating password, session refreshes cleanly.
- [ ] Access tokens reside strictly in memory (`localStorage` and `sessionStorage` contain zero auth tokens).
- [ ] Create Departments (`CS`, `EC`) and Classes (`CS-A`, `EC-A`) -> `2xx` toast confirmation; duplicate codes return clear `409` conflict banner.
- [ ] Create College Admin and Department HOD accounts (`DEPARTMENT_ADMIN` scoped to `CS`), test Unlock / Reset Password / Deactivate / Reactivate on an admin account (`2xx` + audit row recorded).
- [ ] Open Timetable Builder -> verify `"Only the department HOD can edit timetables"` read-only banner is shown and all edit/save/publish controls are hidden.

---

## 3. College Admin Flow (`/admin-web`)

- [ ] Sign in as College Admin -> Dashboard displays real department/class/user metrics; Departments and Classes CRUD succeed.
- [ ] Open Users & Roles -> confirm cannot assign `SUPER_ADMIN` or unlock/reset/deactivate admin accounts (`403` on backend, hidden in row menu).
- [ ] Bulk CSV import: download Student/Faculty CSV template, upload mixed CSV -> dry-run preview highlights row errors and disables Commit; clean CSV commits atomically and shows generated faculty temporary passwords once.
- [ ] Open Day-Order Calendar -> configure Campus default day order and holiday entries.
- [ ] Open Timetable Builder -> verify read-only mode across departments (`"Only the department HOD can edit timetables"`, Audit History viewable).

---

## 4. HOD (`DEPARTMENT_ADMIN`) Flow (`/admin-web`)

- [ ] Sign in as CS HOD -> Departments & Classes show CS department read-only (`"Classes are managed by the College Admin"`).
- [ ] Provision a Student (register number + DOB) and Faculty (staff ID + temp password) in CS; confirm CSV upload targeting EC returns `403`.
- [ ] Configure CS Day-Order Calendar override (`PUT /api/v1/calendar` for CS; Campus/EC rejected with `403`).
- [ ] **Timetable Publish Flow:** Open Timetable Builder for `CS-A`, save `TimetableConfig` (periods, lunch break, cycle length), add slots (multi-period lab span + multi-faculty), verify cross-class faculty span clash returns `409`, save Draft, and **Publish Timetable**. Verify audit history lists HOD as actor.

---

## 5. Faculty Flow (Mobile App)

- [ ] Sign in on mobile using **Staff ID** + temporary password -> forced **"Set a new password"** screen -> complete rotation (`expo-secure-store` tokens saved, old temp password stops working).
- [ ] Verify published timetable from HOD appears in **Timetable** tab (unpublished drafts are never visible).
- [ ] Open **Attendance** tab on a scheduled non-holiday teaching Day Order -> mark roll call with `PRESENT`/`ABSENT`/`LATE`/`ON_DUTY` -> **Submit** -> confirm `2xx` persistence. Verify editing another faculty's slot is blocked (`403`).
- [ ] Create an Assignment and upload a Learning Material for a taught subject -> confirm attachment downloads cleanly.
- [ ] Publish a class Announcement (optional poster image + `https://` link) -> confirm student receives it.

---

## 6. Student Flow (Mobile App)

- [ ] **Forced Password Change:** Sign in on mobile using **Register Number** + initial DOB (`DDMMYYYY`) -> forced **"Set a new password"** screen rejects matching DOB/current password, accepts new strong password, revokes old tokens.
- [ ] **Account Lockout & Unlock:** Enter 5 wrong passwords -> account locks with `429`; HOD unlocks account in `/admin-web` (`USER_UNLOCKED` audit); student signs in successfully with valid password.
- [ ] **Timetable Publish to Phone:** Open Student **Timetable** & **Home** -> confirm newly published `CS-A` schedule and Day Order appear.
- [ ] **Attendance & Notifications:** After Faculty submits attendance, verify Student **Notifications Center** shows unread badge + notification item, tapping opens Attendance tab, and attendance summary reflects exact updated percentage.
- [ ] Submit assignment PDF + send private 1:1 comment; confirm accessing another student's file download or comment thread returns `403`.
- [ ] Web portal login guard: signing in as Student or Faculty on `/admin-web` displays the `"Please use the mobile app"` gate.
