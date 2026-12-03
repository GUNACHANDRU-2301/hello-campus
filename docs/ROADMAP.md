# HELLO CAMPUS — Product & Engineering Roadmap

Only the current v1.0 mobile milestone is in active development. Future versions (`v1.1+`) are documented for architecture planning and extensibility — **no future-version features are implemented yet**.

---

## v1.0 — Core Academic & Communication Foundation
- **Priority 1 Mobile Screens (Phase D, 1 screen per approval):**
  - Screens 1–5 (Approved/Implemented): Splash + Onboarding, Login, Student Home, Faculty Home, Timetable
  - Screens 6–10 (Planned/In Progress): Attendance, Assignments (**plus assignment comments**), Materials, Announcements + Notifications, Profile + Settings
- **Backend Foundation & Phase 2 Auth Plan:**
  - Academic calendar (`TimetableRepository.getTodayDayOrder()` served strictly by backend, never inferred on device)
  - Per-class/department `TimetableConfig` (periods with start/end times, breaks, day-order cycle length) supplied by the backend (`TimetableRepository.getTimetableConfig()`); mobile defaults in `campusRules.ts` are temporary fallbacks only.
  - Courses, enrollment, timetable, attendance, assignments (including assignment comments), materials, announcements (**backend must also validate announcement links (`https` only) and uploaded images for format, dimensions, and size, backed by an object-storage abstraction**), and push notifications (**FCM push notifications require a custom dev build (`expo-dev-client`), not Expo Go**)
  - **HOD Timetable Management (Manual Entry):**
    - HOD (`= Department Admin`, **confirmed**) manually enters class timetables slot by slot (subject, single/multiple faculty, slot type, multi-period span, free slots) and sets period times and lunch per class.
    - **No PDF import.**
    - **Backend enforces:** faculty conflict detection, draft/publish, versioning, and audit log.
    - **Students and faculty see only PUBLISHED timetables** (drafts are never exposed by student/faculty APIs).
    - **Builder UI platform (mobile vs. web) is an OPEN QUESTION** — do not build the builder UI yet.
  - **Extensible RBAC Role Model (Phase 2 Auth Plan):** Authentication tokens, user records, session claims, and policy guards must be modeled cleanly around extensible role strings/permissions rather than a closed 3-role enum, so future roles (**Warden**, **Office Staff**, **Placement Officer**, **Gate Security**, **Exam Cell**, plus HOD / Department Admin) can be onboarded without breaking existing `student`, `faculty`, and `admin` flows or mobile/web access boundaries.

---

## v1.1 — Campus Life & Operations
- **Events & Workshops:** Event listings, RSVP/registration, schedule reminders, and **venue details**.
- **Lost & Found:** Reporting lost or found campus items with item status updates and claim resolution.

---

## v1.2 — Placements
- **Placement Updates:** Company drives, eligibility rules, deadlines, and **eligibility-based notifications** targeted only to matching students.

---

## v1.3 — Student Services (Unified Request Workflow)
- **Hostel Outpass & Certificate Requests:** Built on **one generic request / approval / status-tracking workflow** engine (configurable request schemas, multi-step approval routing, status timeline, and audit trail) supporting both hostel outpasses (gate verification) and official certificates.

---

## v1.4 — Examinations
- **Exam Module:**
  - **Exam Timetable:** Personalized exam schedule per student/program.
  - **Hall Tickets:** Visible **only during an open exam season** with **QR verification**; access rules enforced server-side.
  - **Exam Results:** Visible **only after official publish** and **only to the record owner**.
  - **Staff-Controlled Season Lifecycle:** Season open/close, hall ticket eligibility, and result publication state must be **strictly enforced by the backend** (API authorization & data filtering) — never merely hidden in the mobile or web UI.

---

## Later (Future Horizon)
- **Online Election:** Secret ballot voting, strict **one-voter-one-vote** guarantee, and verifiable tamper-evident audit log.
- **Admin Web Portal (`admin-web`):** Full administrative console (also serving staff/admin operations not suited to mobile).
- **AI Service:** Smart academic assistant, study aids, and summarization workflows.
- **Figma Redesign:** High-fidelity design pass across updated brand and module surfaces.

---

## Open Questions (Do Not Assume Answers)
1. **New Roles & Permissions:** Exact permission matrix and data scopes for **Warden**, **Office Staff**, **Placement Officer**, **Gate Security**, and **Exam Cell** (`HOD = Department Admin` confirmed).
2. **Staff & HOD Builder UI Surface (Mobile vs. Web):** Whether the HOD manual timetable builder UI (and staff actions like gate QR scanning, hostel approvals, certificate issuance, and exam season controls) belongs on mobile or `admin-web`.
3. **Outpass Approval Rules:** Required approval chain (Warden only vs. advisor/parent consent), curfew exceptions, emergency outpasses, and gate check-out/check-in expiry rules.
4. **Certificate Types & Fees:** Supported certificate categories (bonafide, fee receipt, transfer, conduct, etc.), applicable processing fees/payment gateway needs, and digital signature/stamp requirements.
5. **Assignment Comment Visibility:** Whether assignment comments in v1.0 are strictly private 1:1 (student ↔ faculty on a submission) or support class-wide announcement/clarification threads.
6. **Notification Spam Limits:** Daily/category rate limits, quiet hours, digest vs. instant push rules, and override rules for urgent placement/exam alerts.
7. **Hall Ticket Block Rules:** Conditions that block hall ticket generation (e.g., attendance below threshold, pending fees, disciplinary holds) and whether overrides require Exam Cell approval.
8. **Maker-Checker for Results:** Dual-control approval requirements (entry by Faculty/Exam Cell -> verification -> independent publish sign-off) before results go live.
9. **Bulk Marks Upload:** Required file formats (CSV/XLSX templates), validation rules, partial-failure handling, and audit logging for bulk marks import.
