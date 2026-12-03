# HELLO CAMPUS — Database Schema & ER Diagram (Phase B1–B4a)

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
```

---

## Table & Constraint Summary

### Phase B2 — Auth, Identity & Extensible RBAC
- **`users`**: `id` (UUID PK), `email` (unique), `full_name`, `password_hash` (`argon2id`), `is_active`, `token_version`, `must_rotate_password`, `last_login_at`.
- **`roles`**: `id` (UUID PK), `code` (unique, extensible string e.g. `STUDENT`, `FACULTY`, `DEPARTMENT_ADMIN`, `COLLEGE_ADMIN`, `SUPER_ADMIN`, plus future `WARDEN`, `OFFICE_STAFF`, etc.), `display_name`, `is_system`, `is_web_only`.
- **`permissions`**: `id` (UUID PK), `code` (unique capability string e.g. `timetable:manage`, `classes:write`).
- **`role_permissions`**: Composite PK `(role_id, permission_id)`.
- **`user_roles`**: `user_id`, `role_id`, `scope_type` (`CAMPUS | DEPARTMENT | HOSTEL | CLASS`), `scope_id`, `assigned_by_user_id`; unique `(user_id, role_id, scope_type, scope_id)`.
- **`refresh_tokens`**: `id`, `user_id`, `family_id`, `token_hash` (unique 64-char SHA-256 hex digest — raw token never stored), `replaced_by_id`, `expires_at`, `revoked_at`. Supports strict rotation and family-wide replay revocation.
- **`auth_audit_logs`**: Immutable audit records (`BOOTSTRAP_SUPER_ADMIN`, `LOGIN_SUCCESS`, `LOGIN_FAILED`, `REFRESH_TOKEN_REUSE_DETECTED`, `LOGOUT`, `PASSWORD_CHANGED`, `ROLE_ASSIGNED`, `USER_PROVISIONED`).

### Phase B3 — Departments, Classes, Academic Profiles, Calendar & Timetables
- **`departments`**: `id` (UUID PK), `code` (unique), `name`, `is_active`.
- **`classes`**: `id` (UUID PK), `department_id` (FK -> `departments`), `code` (unique per department), `name`, `academic_batch`, `semester`, `is_active`.
- **`students`**: `id`, `user_id` (unique FK -> `users`), `roll_number` (unique), `department_id` (FK), `class_id` (FK). Enforces one student = one department + one class.
- **`faculty`**: `id`, `user_id` (unique FK -> `users`), `staff_id` (unique), `initials`, `designation`.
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
