-- CreateEnum
CREATE TYPE "SubstitutionStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateTable
CREATE TABLE "faculty_substitutions" (
    "id" UUID NOT NULL,
    "timetable_slot_id" UUID NOT NULL,
    "substitution_date" DATE NOT NULL,
    "original_faculty_id" UUID NOT NULL,
    "substitute_faculty_id" UUID NOT NULL,
    "reason" VARCHAR(255),
    "created_by" UUID,
    "cancelled_by" UUID,
    "status" "SubstitutionStatus" NOT NULL DEFAULT 'ACTIVE',
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faculty_substitutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "substitution_audit_logs" (
    "id" UUID NOT NULL,
    "substitution_id" UUID,
    "class_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(64) NOT NULL,
    "summary" VARCHAR(255) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "substitution_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "faculty_substitutions_timetable_slot_id_substitution_date_key" ON "faculty_substitutions"("timetable_slot_id", "substitution_date");

-- CreateIndex
CREATE INDEX "faculty_substitutions_substitution_date_status_idx" ON "faculty_substitutions"("substitution_date", "status");

-- CreateIndex
CREATE INDEX "faculty_substitutions_substitute_faculty_id_substitution_da_idx" ON "faculty_substitutions"("substitute_faculty_id", "substitution_date", "status");

-- CreateIndex
CREATE INDEX "faculty_substitutions_original_faculty_id_substitution_date_idx" ON "faculty_substitutions"("original_faculty_id", "substitution_date", "status");

-- CreateIndex
CREATE INDEX "substitution_audit_logs_class_id_idx" ON "substitution_audit_logs"("class_id");

-- CreateIndex
CREATE INDEX "substitution_audit_logs_substitution_id_idx" ON "substitution_audit_logs"("substitution_id");

-- AddForeignKey
ALTER TABLE "faculty_substitutions" ADD CONSTRAINT "faculty_substitutions_timetable_slot_id_fkey" FOREIGN KEY ("timetable_slot_id") REFERENCES "timetable_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_substitutions" ADD CONSTRAINT "faculty_substitutions_original_faculty_id_fkey" FOREIGN KEY ("original_faculty_id") REFERENCES "faculty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_substitutions" ADD CONSTRAINT "faculty_substitutions_substitute_faculty_id_fkey" FOREIGN KEY ("substitute_faculty_id") REFERENCES "faculty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_substitutions" ADD CONSTRAINT "faculty_substitutions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_substitutions" ADD CONSTRAINT "faculty_substitutions_cancelled_by_fkey" FOREIGN KEY ("cancelled_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "substitution_audit_logs" ADD CONSTRAINT "substitution_audit_logs_substitution_id_fkey" FOREIGN KEY ("substitution_id") REFERENCES "faculty_substitutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "substitution_audit_logs" ADD CONSTRAINT "substitution_audit_logs_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "substitution_audit_logs" ADD CONSTRAINT "substitution_audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
