# HELLO CAMPUS — Google Play Store Data Safety Helper

> Reference draft grounded strictly in inspected source code (`backend/prisma/schema.prisma`, `backend/src/modules/*`, `mobile/package.json`, `mobile/src/*`, `docs/SECURITY_REVIEW.md`). Not legal advice.

## Required Play Console URLs
- **Institution:** RVS College of Arts and Science
- **Privacy Policy URL:** `https://hello-campus-admin-web.vercel.app/privacy.html`
- **Account / Data Deletion Request URL:** `https://hello-campus-admin-web.vercel.app/delete-account.html`
- **Contact Email:** `info@rvsgroup.com`

---

## 1. Overview & Security Answers

| Play Console Question | Recommended Answer (Per Code) | Source Basis |
| :--- | :--- | :--- |
| Does your app collect or share any of the required user data types? | **Yes** (Collects personal, academic, and user-uploaded file data) | `schema.prisma`, REST API modules |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (Production mobile builds reject non-HTTPS; Neon DB uses TLS) | `mobile/src/config/apiConfig.ts`, `DATABASE_URL` |
| Do you provide a way for users to request that their data is deleted? | **Yes** (Via web instructions & college admin/email request URL above) | `admin-web/public/delete-account.html` *(Note: no in-app self-delete button today)* |
| Can users create an account inside the app? | **No** (Accounts created only by institutional administrators) | `users.routes.ts` (no public signup route) |

---

## 2. Data Types Collected (Per Codebase Verification)

- **Personal info:**
  - **Name:** Collected (`users.full_name`). *Required* for App functionality & Account management. Not sold; not shared outside campus role scope & infra hosts.
  - **Email address:** Collected (`users.email`). *Required* for Account management, login identifier lookup, and administrative notifications.
  - **User IDs:** Collected (`students.roll_number`, `faculty.staff_id`, internal `users.id` UUID). *Required* for campus authentication and role scoping.
  - **Other info (Student Date of Birth):** Optional (`students.date_of_birth`). Used during provisioning to derive initial `DDMMYYYY` password and block reusing DOB on password change. Redacted in logs; never returned in API profile DTOs.
  - **Phone number:** **No** (no phone column exists in `schema.prisma`).
- **Photos and videos / Files and docs:**
  - **Photos:** Collected only when authorized faculty/admins intentionally upload up to 3 announcement poster images (`expo-image-picker` media library access).
  - **Files and docs:** Collected only when students submit assignments or faculty upload assignment briefs / learning materials (`expo-document-picker`). Stored privately (`StoredFile` in Neon + Cloudflare R2 when enabled / local disk in dev), never via public URLs.
- **App activity / App info and performance:**
  - **Institutional Campus Activity:** Attendance records, timetable slots, assignment submissions/comments, announcement reads, and in-app notifications are generated inside the institutional workspace.
  - **Diagnostics / HTTP logs:** Backend `pino-http` logs request paths, status codes, latency, IP/user-agent headers, and `X-Request-Id` (`AuthAuditLog` records login/lockout/password-change/lifecycle events). **No Crashlytics, Firebase Analytics, or third-party analytics SDKs are installed in `mobile/package.json`.**
- **Data Types NOT Collected (Verify `No` in Play Console):**
  - Location (precise or approximate)
  - Contacts, SMS or MMS, Call logs
  - Financial / Payment info
  - Health & fitness
  - Camera capture or Microphone audio (`expo-camera` / audio recording absent)
  - Web browsing history
  - Device or Advertising ID (`AAID`)
  - Firebase Cloud Messaging (`FCM`) push tokens *(Schema tables exist, but FCM SDK and endpoints are **not wired** in the current release).*

---

## 3. Data Sharing & Processors

- **Sold to third parties / Advertising:** **No.** Zero ad networks or marketing trackers in `mobile/package.json` or `admin-web/package.json`.
- **Infrastructure Service Providers (Data Processors):**
  - **Render** (Backend API hosting)
  - **Neon PostgreSQL (Singapore)** (Primary relational DB)
  - **Vercel** (Admin Portal & static legal page hosting)
  - **Cloudflare R2** (Optional private object storage)
  - **Expo EAS** (App build service only — not runtime user data transfer)

---

## 4. `[CONFIRM: ...]` Decisions Before Submitting Play Store Form

- `[CONFIRM: Legal Operator Entity Name]` *(Institution confirmed: RVS College of Arts and Science)*
- `[CONFIRM: Confirm Neon PostgreSQL Singapore region and Render backend hosting region]`
- `[CONFIRM: Retention duration for academic records (attendance, graded submissions, audit logs) after graduation or account deletion]`
- `[CONFIRM: Deletion request completion SLA / expected timeline (e.g., 15–30 days)]`
- `[CONFIRM: Grievance officer name/designation and response SLA]`
- `[CONFIRM: Confirm whether permanent database erasure script/SOP exists alongside `isActive = false` account deactivation for verified deletion requests]`
- `[CONFIRM: Confirm college policy / minor-student parental consent notice if under-18 students enroll]`
