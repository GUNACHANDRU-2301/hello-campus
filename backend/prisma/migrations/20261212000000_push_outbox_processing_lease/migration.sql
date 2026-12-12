-- AlterEnum
ALTER TYPE "PushDeliveryStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';

-- AlterTable
ALTER TABLE "push_delivery_outbox"
  ADD COLUMN "locked_at" TIMESTAMP(3),
  ADD COLUMN "locked_by" VARCHAR(64);

-- CreateIndex
CREATE INDEX "push_delivery_outbox_status_locked_at_idx" ON "push_delivery_outbox"("status", "locked_at");
