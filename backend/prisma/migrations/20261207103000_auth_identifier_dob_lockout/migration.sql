-- Forward-only migration: login lockout columns, student DOB, and case-insensitive identifier indexes
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "locked_until" TIMESTAMP(3);

ALTER TABLE "students"
  ADD COLUMN IF NOT EXISTS "date_of_birth" DATE;

CREATE UNIQUE INDEX IF NOT EXISTS "students_roll_number_lower_trim_key"
  ON "students" (LOWER(TRIM("roll_number")));

CREATE UNIQUE INDEX IF NOT EXISTS "faculty_staff_id_lower_trim_key"
  ON "faculty" (LOWER(TRIM("staff_id")));
