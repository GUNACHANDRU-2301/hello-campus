-- AlterEnum
ALTER TYPE "NotificationTargetKind" ADD VALUE IF NOT EXISTS 'EVENT';

-- CreateEnum
CREATE TYPE "EventWorkflowStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'CANCELLED', 'POSTPONED');

-- CreateEnum
CREATE TYPE "EventCategory" AS ENUM ('ACADEMIC', 'CULTURAL', 'SPORTS', 'WORKSHOP', 'SEMINAR', 'CLUB', 'PLACEMENT', 'CAMPUS');

-- CreateEnum
CREATE TYPE "EventVisibility" AS ENUM ('COLLEGE', 'DEPARTMENT', 'CLASS');

-- CreateTable
CREATE TABLE "campus_events" (
    "id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL,
    "category" "EventCategory" NOT NULL DEFAULT 'CAMPUS',
    "venue" VARCHAR(160) NOT NULL,
    "organizing_department_id" UUID,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "is_all_day" BOOLEAN NOT NULL DEFAULT false,
    "is_multi_day" BOOLEAN NOT NULL DEFAULT false,
    "registration_url" VARCHAR(512),
    "workflow_status" "EventWorkflowStatus" NOT NULL DEFAULT 'DRAFT',
    "status_reason" VARCHAR(300),
    "published_at" TIMESTAMPTZ(3),
    "published_by_user_id" UUID,
    "visibility" "EventVisibility" NOT NULL,
    "target_department_id" UUID,
    "poster_file_id" UUID,
    "created_by_user_id" UUID NOT NULL,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "campus_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "campus_events_ends_after_starts_chk" CHECK ("ends_at" > "starts_at")
);

-- CreateTable
CREATE TABLE "event_target_classes" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,

    CONSTRAINT "event_target_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_attachments" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_audit_logs" (
    "id" UUID NOT NULL,
    "event_id" UUID,
    "actor_user_id" UUID,
    "action" VARCHAR(64) NOT NULL,
    "summary" VARCHAR(255) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campus_events_poster_file_id_key" ON "campus_events"("poster_file_id");
CREATE INDEX "campus_events_workflow_status_starts_at_ends_at_idx" ON "campus_events"("workflow_status", "starts_at", "ends_at");
CREATE INDEX "campus_events_visibility_starts_at_idx" ON "campus_events"("visibility", "starts_at");
CREATE INDEX "campus_events_target_department_id_starts_at_idx" ON "campus_events"("target_department_id", "starts_at");
CREATE INDEX "campus_events_organizing_department_id_idx" ON "campus_events"("organizing_department_id");
CREATE INDEX "campus_events_created_by_user_id_workflow_status_idx" ON "campus_events"("created_by_user_id", "workflow_status");
CREATE INDEX "campus_events_deleted_at_idx" ON "campus_events"("deleted_at");

-- CreateIndex
CREATE INDEX "event_target_classes_class_id_idx" ON "event_target_classes"("class_id");
CREATE UNIQUE INDEX "event_target_classes_event_id_class_id_key" ON "event_target_classes"("event_id", "class_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_attachments_file_id_key" ON "event_attachments"("file_id");
CREATE INDEX "event_attachments_event_id_sort_order_idx" ON "event_attachments"("event_id", "sort_order");

-- CreateIndex
CREATE INDEX "event_audit_logs_event_id_idx" ON "event_audit_logs"("event_id");

-- AddForeignKey
ALTER TABLE "campus_events" ADD CONSTRAINT "campus_events_organizing_department_id_fkey" FOREIGN KEY ("organizing_department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "campus_events" ADD CONSTRAINT "campus_events_target_department_id_fkey" FOREIGN KEY ("target_department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campus_events" ADD CONSTRAINT "campus_events_poster_file_id_fkey" FOREIGN KEY ("poster_file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "campus_events" ADD CONSTRAINT "campus_events_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "campus_events" ADD CONSTRAINT "campus_events_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "campus_events" ADD CONSTRAINT "campus_events_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "event_target_classes" ADD CONSTRAINT "event_target_classes_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "campus_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_target_classes" ADD CONSTRAINT "event_target_classes_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_attachments" ADD CONSTRAINT "event_attachments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "campus_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_attachments" ADD CONSTRAINT "event_attachments_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "event_audit_logs" ADD CONSTRAINT "event_audit_logs_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "campus_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "event_audit_logs" ADD CONSTRAINT "event_audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Non-destructive RBAC permission provisioning for existing databases
INSERT INTO "permissions" ("id", "code", "description")
VALUES
  (gen_random_uuid(), 'event:read', 'View scoped campus, department, and class events'),
  (gen_random_uuid(), 'event:submit', 'Submit draft/pending campus event requests for approval'),
  (gen_random_uuid(), 'event:manage_department', 'Manage, publish, cancel, or postpone department events'),
  (gen_random_uuid(), 'event:manage_college', 'Manage, publish, cancel, or postpone college-wide events'),
  (gen_random_uuid(), 'event:approve', 'Approve or reject submitted faculty event requests')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('event:read')
WHERE r."code" IN ('STUDENT', 'FACULTY', 'DEPARTMENT_ADMIN', 'COLLEGE_ADMIN', 'SUPER_ADMIN')
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('event:submit')
WHERE r."code" IN ('FACULTY', 'DEPARTMENT_ADMIN', 'COLLEGE_ADMIN', 'SUPER_ADMIN')
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('event:manage_department', 'event:approve')
WHERE r."code" IN ('DEPARTMENT_ADMIN', 'COLLEGE_ADMIN', 'SUPER_ADMIN')
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('event:manage_college')
WHERE r."code" IN ('COLLEGE_ADMIN', 'SUPER_ADMIN')
ON CONFLICT DO NOTHING;
