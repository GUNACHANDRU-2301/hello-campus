# HELLO CAMPUS — Database Schema & ER Diagram (Phase B1–B4b)

Target engine: **PostgreSQL 16+ (Neon)** managed via **Prisma ORM** (`prisma/schema.prisma`, `DATABASE_URL` pooled + `DIRECT_URL` direct for migrations).

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : holds
    users ||--o{ user_roles : assigned
    roles ||--o{ user_roles : granted_via
    roles ||--o{ role_permissions : has
    permissions ||--o{ role_permissions : mapped_to
    users ||--o{ auth_audit_logs : triggers

    users ||--o| students : student_profile
    users ||--o| faculty : faculty_profile
    departments ||--o{ classes : owns
    departments ||--o{ students : contains
    classes ||--o{ students : enrolls
    faculty ||--o{ faculty_departments : teaches_in
    departments ||--o{ faculty_departments : includes

    departments ||--o{ academic_calendar_days : overrides
    classes ||--o| timetable_configs : configures
    classes ||--o{ timetables : versioned
    timetables ||--o{ timetable_slots : contains
    timetable_slots ||--o{ timetable_slot_faculty : assigned_to
    faculty ||--o{ timetable_slot_faculty : teaches
    timetables ||--o{ timetable_audit_logs : tracks
    classes ||--o{ timetable_audit_logs : audited_for

    timetable_slots ||--o{ attendance_sessions : conducted_for
    classes ||--o{ attendance_sessions : hosts
    faculty ||--o{ attendance_sessions : conducts
    attendance_sessions ||--o{ attendance_records : contains
    students ||--o{ attendance_records : recorded_in
    attendance_sessions ||--o{ attendance_audit_logs : logs
    classes ||--o{ attendance_audit_logs : audits

    users ||--o{ stored_files : uploads
    classes ||--o{ assignments : assigns
    faculty ||--o{ assignments : authors
    stored_files ||--o| assignments : brief_attachment
    assignments ||--o{ assignment_submissions : collects
    students ||--o{ assignment_submissions : submits
    stored_files ||--o| assignment_submissions : submission_blob
    assignments ||--o{ assignment_comments : hosts_threads
    students ||--o{ assignment_comments : thread_owner
    classes ||--o{ learning_materials : receives
    faculty ||--o{ learning_materials : publishes
    stored_files ||--o| learning_materials : material_blob
    classes ||--o{ academic_content_audit_logs : tracks_content
```

---

## Table & Constraint Summary

### Phase B2 — Auth, Identity & Extensible RBAC
- **`users`**: `id` (UUID PK), `email` (unique), `full_name`, `password_hash` (`argon2id`), `is_active`, `token_version`, `must_rotate_password`, `failed_login_attempts`, `locked_until`, `last_login_at`.
- **`roles`**: `id` (UUID PK), `code` (unique, extensible string e.g. `STUDENT`, `FACULTY`, `DEPARTMENT_ADMIN`, `COLLEGE_ADMIN`, `SUPER_ADMIN`, plus future `WARDEN`, `OFFICE_STAFF`, etc.), `display_name`, `is_system`, `is_web_only`.
- **`permissions`**: `id` (UUID PK), `code` (unique capability string e.g. `timetable:manage`, `classes:write`).
- **`role_permissions`**: Composite PK `(role_id, permission_id)`.
- **`user_roles`**: `user_id`, `role_id`, `scope_type` (`CAMPUS | DEPARTMENT | HOSTEL | CLASS`), `scope_id`, `assigned_by_user_id`; unique `(user_id, role_id, scope_type, scope_id)`.
- **`refresh_tokens`**: `id`, `user_id`, `family_id`, `token_hash` (unique 64-char SHA-256 hex digest — raw token never stored), `replaced_by_id`, `expires_at`, `revoked_at`. Supports strict rotation and family-wide replay revocation.
- **`auth_audit_logs`**: Immutable audit records (`BOOTSTRAP_SUPER_ADMIN`, `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGIN_LOCKED`, `REFRESH_TOKEN_REUSE_DETECTED`, `LOGOUT`, `PASSWORD_CHANGED`, `ROLE_ASSIGNED`, `USER_PROVISIONED`).

### Phase B3 — Departments, Classes, Academic Profiles, Calendar & Timetables
- **`departments`**: `id` (UUID PK), `code` (unique), `name`, `is_active`.
- **`classes`**: `id` (UUID PK), `department_id` (FK -> `departments`), `code` (unique per department), `name`, `academic_batch`, `semester`, `is_active`.
- **`students`**: `id`, `user_id` (unique FK -> `users`), `roll_number` (unique + functional case-insensitive index `students_roll_number_lower_trim_key`), `date_of_birth` (`DATE`, nullable in DB for pre-migration safety, required for student provisioning), `department_id` (FK), `class_id` (FK). Enforces one student = one department + one class.
- **`faculty`**: `id`, `user_id` (unique FK -> `users`), `staff_id` (unique + functional case-insensitive index `faculty_staff_id_lower_trim_key`), `initials`, `designation`. Global check guarantees register numbers and staff IDs cannot collide across `students` and `faculty`.
- **`faculty_departments`**: Composite PK `(faculty_id, department_id)`, `is_primary`. Allows faculty to belong to and teach across multiple departments and classes.
- **`academic_calendar_days`**: `calendar_date` (`DATE`), `scope_key` (`'CAMPUS'` or department UUID), `department_id` (nullable FK), `day_order`, `is_holiday`, `holiday_reason`, `updated_by_user_id`; unique `(calendar_date, scope_key)`.
- **`timetable_configs`**: `id`, `class_id` (unique FK -> `classes`, 1:1 per class), `day_order_cycle_length`, `periods_per_day`, `periods_json`, `breaks_json`.
- **`timetables`**: `id`, `class_id`, `academic_term`, `version`, `status` (`DRAFT | PUBLISHED | ARCHIVED`), `created_by_user_id`, `published_by_user_id`, `published_at`. Unique `(class_id, academic_term, version)` plus PostgreSQL partial unique index `timetables_one_published_per_class_term_idx` ensuring at most one `PUBLISHED` timetable per `(class_id, academic_term)`.
- **`timetable_slots`**: `id`, `timetable_id` (FK -> `timetables`), `day_order`, `period_number`, `period_span`, `slot_type` (`THEORY | PRACTICAL | PROJECT | LIBRARY | FREE`), `course_code`, `course_title`, `room`, `batch_or_section`.
- **`timetable_slot_faculty`**: Composite PK `(slot_id, faculty_id)` enabling multi-faculty slots, faculty conflict overlap checks across classes/spans, and derived faculty timetables from `PUBLISHED` class slots.
- **`timetable_audit_logs`**: Tracks `TIMETABLE_CONFIG_UPDATED`, `TIMETABLE_DRAFT_SAVED`, and `TIMETABLE_PUBLISHED` events per class/timetable.

### Phase B4a — Attendance
- **`attendance_sessions`**: `id` (UUID PK), `timetable_slot_id` (FK -> `timetable_slots`), `class_id` (FK -> `classes`), `faculty_id` (FK -> `faculty`), `session_date` (`DATE`), `day_order`, `period_number`, `period_span`, `course_code`, `course_title`, `submitted_at`, `editable_until`. Enforces duplicate-session protection via `UNIQUE(timetable_slot_id, session_date)`.
- **`attendance_records`**: `id` (UUID PK), `session_id` (FK -> `attendance_sessions`), `student_id` (FK -> `students`), `status` (`AttendanceStatus`: `PRESENT | ABSENT | LATE | ON_DUTY`), `marked_by_user_id` (FK -> `users`). Enforces `UNIQUE(session_id, student_id)`.
- **`attendance_audit_logs`**: `id` (UUID PK), `session_id` (FK -> `attendance_sessions`), `class_id` (FK -> `classes`), `actor_user_id` (FK -> `users`), `action` (`ATTENDANCE_MARKED | ATTENDANCE_UPDATED | ATTENDANCE_HOD_CORRECTION`), `summary`, `metadata` (`JSONB`).

### Phase B4b — Assignments, Submissions, Private Threads, Materials & File Storage
- **`stored_files`**: `id` (UUID PK), `storage_provider` (`'local'`), `storage_key` (UUID key, unique), `original_name` (sanitized), `detected_mime_type` (magic-byte verified), `extension`, `size_bytes`, `sha256`, `uploaded_by_user_id`. No public URLs stored or exposed.
- **`assignments`**: `id` (UUID PK), `class_id` (FK -> `classes`), `faculty_id` (FK -> `faculty`), `course_code`, `course_title`, `title`, `description`, `due_at`, `allow_resubmission`, `allow_late_submission`, `attachment_file_id` (nullable unique FK -> `stored_files`).
- **`assignment_submissions`**: `id` (UUID PK), `assignment_id` (FK -> `assignments`), `student_id` (FK -> `students`), `attachment_file_id` (unique FK -> `stored_files`), `submitted_at`, `is_late`, `status` (`SUBMITTED | GRADED`), `score_label`, `feedback`. Enforces `UNIQUE(assignment_id, student_id)`.
- **`assignment_comments`**: `id` (UUID PK), `assignment_id` (FK -> `assignments`), `thread_student_id` (FK -> `students`), `author_user_id` (FK -> `users`), `author_role`, `visibility` (`'private'`), `body`. Enforces isolated 1:1 student-faculty threads.
- **`learning_materials`**: `id` (UUID PK), `class_id` (FK -> `classes`), `faculty_id` (FK -> `faculty`), `course_code`, `course_title`, `title`, `file_type`, `file_id` (unique FK -> `stored_files`).
- **`academic_content_audit_logs`**: Tracks `ASSIGNMENT_CREATED`, `ASSIGNMENT_SUBMITTED`, `ASSIGNMENT_RESUBMITTED`, `ASSIGNMENT_COMMENT_POSTED`, and `MATERIAL_UPLOADED`.

### Phase B5 — Announcements, Read Receipts & Notification Structures (`20261203180000_phase_b5_announcements_profile_notifications`)
- **`announcements`**: `id` (UUID PK), `title`, `body`, `category` (`ACADEMIC | EXAM | CAMPUS | URGENT`), `priority` (`NORMAL | IMPORTANT | URGENT | HIGH`), `audience` (`CLASS | DEPARTMENT | ALL`), `target_class_id` (nullable FK -> `classes`), `target_department_id` (nullable FK -> `departments`), `is_pinned`, `published_at`, `edited_at` (set only on real edits), `deleted_at`, `deleted_by_user_id` (soft-delete audit), event metadata (`event_title`, `registration_url`, `registration_deadline`, `event_start`, `event_end`, `venue`), `author_user_id`, `author_faculty_id`.
- **`announcement_images`**: `id`, `announcement_id` (cascade), `file_id` (unique FK -> `stored_files`), `width`, `height`, `alt_text`, `sort_order`. Served privately via `/api/v1/files/:fileId/download` gated on current announcement visibility & non-deleted status.
- **`announcement_reads`**: Per-user read receipts (`UNIQUE(announcement_id, user_id)`).
- **`announcement_audit_logs`**: Tracks `ANNOUNCEMENT_CREATED`, `ANNOUNCEMENT_UPDATED`, and `ANNOUNCEMENT_SOFT_DELETED` actions.
- **In-App Notifications Active (Step 4b):** `notifications` (`user_id`, `dedupe_key` unique idempotency per user, `title`, `body`, `target_kind`, `target_id`, `is_unread`, `created_at`) and `notification_preferences` (`announcements`, `assignments`, `timetable_and_attendance`) written atomically via batched `createMany` in announcement/assignment/attendance/timetable transactions.
- **Push Dispatch Tables Reserved for Batch 5:** `attendance_threshold_states`, `fcm_device_tokens`, and `push_delivery_outbox`.
