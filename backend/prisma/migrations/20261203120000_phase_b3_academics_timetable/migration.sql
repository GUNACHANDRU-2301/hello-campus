-- Phase B3 Migration: Departments, Classes, Students, Faculty, Academic Day-Order Calendar, TimetableConfig, Slots, Draft/Publish, Audit Log

CREATE TYPE "TimetableStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "TimetableSlotType" AS ENUM ('THEORY', 'PRACTICAL', 'PROJECT', 'LIBRARY', 'FREE');

CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "classes" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "code" VARCHAR(48) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "academic_batch" VARCHAR(32) NOT NULL,
    "semester" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "roll_number" VARCHAR(48) NOT NULL,
    "department_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "faculty" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "staff_id" VARCHAR(48) NOT NULL,
    "initials" VARCHAR(16) NOT NULL,
    "designation" VARCHAR(120),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "faculty_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "faculty_departments" (
    "faculty_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "faculty_departments_pkey" PRIMARY KEY ("faculty_id","department_id")
);

CREATE TABLE "academic_calendar_days" (
    "id" UUID NOT NULL,
    "calendar_date" DATE NOT NULL,
    "scope_key" VARCHAR(64) NOT NULL,
    "department_id" UUID,
    "day_order" INTEGER,
    "is_holiday" BOOLEAN NOT NULL DEFAULT false,
    "holiday_reason" VARCHAR(160),
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "academic_calendar_days_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "timetable_configs" (
    "id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "day_order_cycle_length" INTEGER NOT NULL DEFAULT 6,
    "periods_per_day" INTEGER NOT NULL,
    "periods_json" JSONB NOT NULL,
    "breaks_json" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "timetable_configs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "timetables" (
    "id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "academic_term" VARCHAR(48) NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "TimetableStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by_user_id" UUID,
    "published_by_user_id" UUID,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "timetables_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "timetable_slots" (
    "id" UUID NOT NULL,
    "timetable_id" UUID NOT NULL,
    "day_order" INTEGER NOT NULL,
    "period_number" INTEGER NOT NULL,
    "period_span" INTEGER NOT NULL DEFAULT 1,
    "slot_type" "TimetableSlotType" NOT NULL DEFAULT 'THEORY',
    "course_code" VARCHAR(32) NOT NULL,
    "course_title" VARCHAR(160) NOT NULL,
    "room" VARCHAR(64) NOT NULL,
    "batch_or_section" VARCHAR(32),
    CONSTRAINT "timetable_slots_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "timetable_slot_faculty" (
    "slot_id" UUID NOT NULL,
    "faculty_id" UUID NOT NULL,
    CONSTRAINT "timetable_slot_faculty_pkey" PRIMARY KEY ("slot_id","faculty_id")
);

CREATE TABLE "timetable_audit_logs" (
    "id" UUID NOT NULL,
    "timetable_id" UUID,
    "class_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(64) NOT NULL,
    "summary" VARCHAR(255) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "timetable_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");
CREATE UNIQUE INDEX "classes_department_id_code_key" ON "classes"("department_id", "code");
CREATE INDEX "classes_department_id_idx" ON "classes"("department_id");
CREATE UNIQUE INDEX "students_user_id_key" ON "students"("user_id");
CREATE UNIQUE INDEX "students_roll_number_key" ON "students"("roll_number");
CREATE INDEX "students_department_id_idx" ON "students"("department_id");
CREATE INDEX "students_class_id_idx" ON "students"("class_id");
CREATE UNIQUE INDEX "faculty_user_id_key" ON "faculty"("user_id");
CREATE UNIQUE INDEX "faculty_staff_id_key" ON "faculty"("staff_id");
CREATE UNIQUE INDEX "academic_calendar_days_calendar_date_scope_key_key" ON "academic_calendar_days"("calendar_date", "scope_key");
CREATE INDEX "academic_calendar_days_calendar_date_idx" ON "academic_calendar_days"("calendar_date");
CREATE UNIQUE INDEX "timetable_configs_class_id_key" ON "timetable_configs"("class_id");
CREATE UNIQUE INDEX "timetables_class_id_academic_term_version_key" ON "timetables"("class_id", "academic_term", "version");
CREATE INDEX "timetables_class_id_status_idx" ON "timetables"("class_id", "status");
CREATE UNIQUE INDEX "timetables_one_published_per_class_term_idx" ON "timetables"("class_id", "academic_term") WHERE "status" = 'PUBLISHED';
CREATE INDEX "timetable_slots_timetable_id_day_order_idx" ON "timetable_slots"("timetable_id", "day_order");
CREATE INDEX "timetable_slot_faculty_faculty_id_idx" ON "timetable_slot_faculty"("faculty_id");
CREATE INDEX "timetable_audit_logs_class_id_idx" ON "timetable_audit_logs"("class_id");
CREATE INDEX "timetable_audit_logs_timetable_id_idx" ON "timetable_audit_logs"("timetable_id");

ALTER TABLE "classes" ADD CONSTRAINT "classes_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "students" ADD CONSTRAINT "students_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "students" ADD CONSTRAINT "students_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "students" ADD CONSTRAINT "students_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "faculty" ADD CONSTRAINT "faculty_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "faculty_departments" ADD CONSTRAINT "faculty_departments_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculty"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "faculty_departments" ADD CONSTRAINT "faculty_departments_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "academic_calendar_days" ADD CONSTRAINT "academic_calendar_days_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "academic_calendar_days" ADD CONSTRAINT "academic_calendar_days_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "timetable_configs" ADD CONSTRAINT "timetable_configs_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "timetables" ADD CONSTRAINT "timetables_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "timetables" ADD CONSTRAINT "timetables_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "timetables" ADD CONSTRAINT "timetables_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_timetable_id_fkey" FOREIGN KEY ("timetable_id") REFERENCES "timetables"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "timetable_slot_faculty" ADD CONSTRAINT "timetable_slot_faculty_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "timetable_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "timetable_slot_faculty" ADD CONSTRAINT "timetable_slot_faculty_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculty"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "timetable_audit_logs" ADD CONSTRAINT "timetable_audit_logs_timetable_id_fkey" FOREIGN KEY ("timetable_id") REFERENCES "timetables"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "timetable_audit_logs" ADD CONSTRAINT "timetable_audit_logs_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "timetable_audit_logs" ADD CONSTRAINT "timetable_audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
