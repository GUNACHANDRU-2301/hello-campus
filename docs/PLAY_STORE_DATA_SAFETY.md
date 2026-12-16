# HELLO CAMPUS — Google Play Store Data Safety Guide (`v1.1.0`)

> **Last Updated:** December 14, 2026
> **App Version:** `1.1.0` | **Android Package:** `com.hellocampus.mobile`
> **Verification Basis:** Strictly verified against `backend/prisma/schema.prisma`, `backend/src/config/env.ts`, `backend/src/lib/logger.ts`, `backend/src/modules/*`, `mobile/app.json`, `mobile/package.json`, `mobile/src/*`, and `admin-web/public/{privacy,delete-account}.html`. Not legal advice.

---

## Required Google Play Console & Hosting URLs

- **Institution / App Context:** RVS College of Arts and Science (`admin-web/public/*.html`) / Developer Contact `techmcarvscas@gmail.com` (`privacy-site/`)
- **Primary In-App & Admin Web Privacy Policy URL:** `https://hello-campus-admin-web.vercel.app/privacy.html` (linked from `mobile/src/config/legalUrls.ts` & `admin-web/src/config/legalUrls.ts`)
- **Standalone Privacy Policy Mirror (Netlify):** `https://helpful-sopapillas-529b0b.netlify.app/` (`privacy-site/index.html`)
- **Account & Data Deletion Request URL:** `https://hello-campus-admin-web.vercel.app/delete-account.html`
- **Institutional Contact Email:** `info@rvsgroup.com` *(and Developer Privacy Contact `techmcarvscas@gmail.com` on standalone `privacy-site/`)*

---

## 1. Play Console Overview Questions

| Play Console Question | Recommended Answer (Code-Verified) | Source Code & Architecture Basis |
| :--- | :--- | :--- |
| **Does your app collect or share any of the required user data types?** | **Yes** (Collects required identity/academic data, user-uploaded files/images, diagnostics, and active FCM device tokens) | `backend/prisma/schema.prisma`, REST API modules, `pushNotifications.ts` |
| **Is all of the user data collected by your app encrypted in transit?** | **Yes** (Production mobile builds reject non-HTTPS API URLs and embedded credentials; Neon PostgreSQL uses TLS) | `mobile/src/config/apiConfig.ts`, `DATABASE_URL` |
| **Do you provide a way for users to request that their data is deleted?** | **Yes** (Via documented web instructions & institutional email/admin request workflow) | `admin-web/public/delete-account.html` *(Note: no automated self-service delete button inside the mobile app)* |
| **Do you provide a way for users to request deletion of some/all data without deleting the account?** | **Yes (Partial / Administrative)** | Users can clear local cache (`hello_campus.cached_profile`), sign out (unregisters FCM token & clears `expo-secure-store`), or request record corrections/erasure via `info@rvsgroup.com` / Admin *(Confirm exact non-academic erasure SOP)* |
| **Can users create an account inside the app?** | **No** (Provisioned exclusively by College/Department Administrators) | `users.routes.ts` (no public registration route) |

---

## 2. Collection vs. Sharing Analysis (Google Play Service Provider Exception)

Under Google Play Data Safety rules:
- **Collected:** User data transmitted off the device to your backend or service providers (including **Render**, **Neon PostgreSQL**, and **Firebase Cloud Messaging**) counts as **Collected** unless covered by a narrow end-to-end-encrypted exemption (which does **not** apply here).
- **Shared:** HELLO CAMPUS does **not** sell user data, serve ads, run behavioral analytics, or disclose data to independent third parties. Under Google Play's **Service Provider exception**, transferring data strictly to infrastructure processors acting on the developer/institution's behalf (**Render**, **Neon PostgreSQL**, **FCM for push delivery**, and **Cloudflare R2 once enabled**) is declared as **Collected** and **Not Shared (`No` for Sharing)**—assuming all vendor agreements restrict independent secondary use.
- **Not Transferred Off-Device (Exempt from Collection Declaration):** Device-local UI preferences (`hello_campus.theme_mode`, `hello_campus.theme_accent`) stored only in local `AsyncStorage` stay exclusively on the user's device and are never uploaded.
- **Build-Only Tooling (Not Runtime Collection):** **Expo / EAS** is used strictly at build time to compile APK/AAB releases; no Expo runtime analytics or OTA telemetry SDK collects end-user data.

---

## 3. Data Types Declaration Matrix (`v1.1.0`)

### A. Declared as COLLECTED

| Google Play Category & Data Type | Collected | Shared | Ephemeral? | Required or Optional | Purpose(s) | Exact Verified Code Basis |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| **Personal info → Name** | **Yes** | **No** | No | Required | App functionality, Account management | `users.full_name`; controlled corrections logged via `STUDENT_DETAILS_UPDATED` |
| **Personal info → Email address** | **Yes** | **No** | No | Required | App functionality, Account management, Developer/campus communications | `users.email` (login lookup, admin management) |
| **Personal info → User IDs** | **Yes** | **No** | No | Required | App functionality, Account management, Fraud prevention & security | `users.id` (UUID), `students.roll_number`, `faculty.staff_id` |
| **Personal info → Other info** *(Date of Birth, optional)* | **Yes** | **No** | No | Optional | Account management, Security (initial onboarding password & reuse prevention) | `students.date_of_birth` (optional at student creation; omitted from API profile DTOs & redacted in logs) |
| **Photos and videos → Photos** | **Yes** | **No** | No | Optional (user-initiated) | App functionality | Announcement images & Campus Event posters uploaded via `expo-image-picker` & `StoredFile` |
| **Files and docs → Files and docs** | **Yes** | **No** | No | Optional (user-initiated) | App functionality | Assignments briefs/submissions, learning materials, Announcement attachments (`PDF/DOCX/XLSX/PPTX/JPG/PNG`, max 10 MB, max 5 files), Event attachments (`StoredFile`) |
| **App activity → Other actions** *(Campus records)* | **Yes** | **No** | No | Required / Functional | App functionality, Account management | Attendance sessions/records, timetables, **Faculty Substitutions**, submissions/comments, announcements & read receipts, **Campus Events**, notification category preferences |
| **App info and performance → Diagnostics** *(HTTP & Audit telemetry)* | **Yes** | **No** | No | Required | Security, Fraud prevention & compliance, Diagnostics | Backend `pino-http` (`X-Request-Id`, route, status, IP, user-agent; tokens/passwords/DOB redacted) & audit tables (`AuthAuditLog`, `AttendanceAuditLog`, `SubstitutionAuditLog`, `EventAuditLog`, etc.). *Zero third-party crash/analytics SDKs.* |
| **Device or other IDs → Device or other IDs** *(FCM token & device model label)* | **Yes** | **No** | No | Optional *(user grants notification permission)* | App functionality (Campus push notifications & deep linking) | **Active in `v1.1.0`:** `POST_NOTIFICATIONS`, `getDevicePushTokenAsync()`, `Device.modelName ?? Device.deviceName` (`deviceLabel`), stored in `fcm_device_tokens`, delivered via `push_delivery_outbox`, unregistered on sign-out |

### B. Declared as NOT Collected (`No`)

Verified absent in `mobile/package.json`, `mobile/app.json`, and `backend/prisma/schema.prisma`:
- **Personal info → Phone number** (`No` — no phone column exists in database schema)
- **Location** (Precise or Approximate: `No`)
- **Contacts, Calendar (OS personal calendar), SMS or MMS, Emails (personal inbox), Phone/Call logs** (`No`)
- **Audio files, Music files, Microphone audio capture, Live Camera capture** (`No` — `expo-camera` and audio capture absent; only system image/document pickers used on explicit user tap)
- **Health & fitness, Financial info, Web browsing history** (`No`)
- **Advertising ID (`AAID`) & Analytics/Ad SDKs** (`No`)

---

## 4. Current Storage Status vs. Future Cloudflare R2 Amendment

### Current Production Storage Disclosure (`v1.1.0`)
- Backend code supports `STORAGE_PROVIDER=local` (default in `backend/src/config/env.ts`) and optional `STORAGE_PROVIDER=r2` (`backend/src/modules/files/r2Storage.ts`).
- Because **Cloudflare R2 production provisioning is currently deferred**, uploaded attachments, submissions, materials, and posters currently pass through and reside in **Render backend storage (`local`)** while metadata is stored in **Neon PostgreSQL**. Both privacy policies disclose this accurately and do **not** claim R2 is already storing live production files.

### Ready-to-Insert Future Cloudflare R2 Policy Amendment
*When `hello-campus-attachments` (private Cloudflare R2 bucket) is enabled in production (`STORAGE_PROVIDER=r2`), update `admin-web/public/privacy.html` (Section 04) and `privacy-site/index.html` (Section 09) as follows:*

> **Cloudflare R2 (Active Private Object Storage):** Uploaded academic documents, assignment submissions, learning materials, announcement attachments, and campus event posters/attachments are stored encrypted in transit in a private Cloudflare R2 bucket (`hello-campus-attachments`) with public bucket access disabled. Files never receive direct public bucket URLs and are streamed exclusively through authenticated, role- and audience-scoped HELLO CAMPUS backend API endpoints. Storage keys and cryptographic checksums (`SHA-256`) are tracked in Neon PostgreSQL.

*(Note: Enabling R2 adds Cloudflare R2 as an active infrastructure processor under the same Service Provider exception; no new Play Console Data Safety category needs to be added unless public file URLs or cross-app sharing are introduced, which is disallowed by design.)*

---

## 5. `[CONFIRM: ...]` Institutional & Legal Checklist Before Play Console Submission

1. **`[CONFIRM: Primary Legal Host Domain]`** — Confirm whether Play Console listing uses `https://hello-campus-admin-web.vercel.app/privacy.html` (already linked inside `mobile/src/config/legalUrls.ts` & `admin-web/src/config/legalUrls.ts`) or `https://helpful-sopapillas-529b0b.netlify.app/` (`privacy-site/`), and unify contact/controller naming (`RVS College of Arts and Science` / `info@rvsgroup.com` vs `Gunachandru Sakthivel` / `techmcarvscas@gmail.com`) if desired.
2. **`[CONFIRM: Neon PostgreSQL & Render Hosting Regions]`** — Verify and lock exact production database/API region names (e.g., Neon Singapore, Render region) across Section 04 / Section 09.
3. **`[CONFIRM: Academic & Audit Record Retention Period]`** — Define exact retention duration (e.g., 5–7 years post-graduation/separation) for attendance, submissions, substitutions, events, and audit logs.
4. **`[CONFIRM: Permanent Account Deletion SOP & Completion SLA]`** — Confirm operational SOP and SLA (e.g., 15–30 days) for permanently deleting personal PII while retaining institutional academic records alongside `isActive = false` deactivation.
5. **`[CONFIRM: Minor / Under-18 Student Consent & Notice Policy]`** — Confirm institution enrollment notice / parental consent workflow if students under 18 (or applicable digital consent age) use the app.
6. **`[CONFIRM: Grievance Officer Name, Designation & Response SLA]`** — Fill institutional grievance contact details required by applicable privacy regulations.
