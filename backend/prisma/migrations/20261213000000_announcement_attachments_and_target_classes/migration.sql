-- CreateTable
CREATE TABLE "announcement_attachments" (
    "id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_target_classes" (
    "id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,

    CONSTRAINT "announcement_target_classes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "announcement_attachments_file_id_key" ON "announcement_attachments"("file_id");

-- CreateIndex
CREATE INDEX "announcement_attachments_announcement_id_sort_order_idx" ON "announcement_attachments"("announcement_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_target_classes_announcement_id_class_id_key" ON "announcement_target_classes"("announcement_id", "class_id");

-- CreateIndex
CREATE INDEX "announcement_target_classes_class_id_idx" ON "announcement_target_classes"("class_id");

-- AddForeignKey
ALTER TABLE "announcement_attachments" ADD CONSTRAINT "announcement_attachments_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_attachments" ADD CONSTRAINT "announcement_attachments_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_target_classes" ADD CONSTRAINT "announcement_target_classes_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_target_classes" ADD CONSTRAINT "announcement_target_classes_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
