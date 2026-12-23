-- Files move from the database to object storage. Nothing is deleted: `data` stays, and new files have a
-- storageKey instead. scripts/move-files-to-storage.ts copies the old ones.

-- AlterTable
ALTER TABLE "Image" ADD COLUMN     "storageKey" TEXT,
ALTER COLUMN "data" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Resume" ADD COLUMN     "storageKey" TEXT,
ALTER COLUMN "data" DROP NOT NULL;

-- CreateTable
CREATE TABLE "FileDeletion" (
    "storageKey" TEXT NOT NULL,
    "deleteAfter" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FileDeletion_pkey" PRIMARY KEY ("storageKey")
);

-- CreateIndex
CREATE INDEX "FileDeletion_deleteAfter_idx" ON "FileDeletion"("deleteAfter");

-- CreateIndex
CREATE UNIQUE INDEX "Image_storageKey_key" ON "Image"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "Resume_storageKey_key" ON "Resume"("storageKey");


-- Rules the database itself enforces, whatever code writes the row

-- A file is somewhere
ALTER TABLE "Image" ADD CONSTRAINT "Image_has_file" CHECK (num_nonnulls("data", "storageKey") > 0);
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_has_file" CHECK (num_nonnulls("data", "storageKey") > 0);

-- A deleted picture or CV takes its stored file with it, also when it goes with its job, profile or user
CREATE FUNCTION "queue_file_deletion"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "FileDeletion" ("storageKey", "deleteAfter") VALUES (OLD."storageKey", now() AT TIME ZONE 'UTC')
  ON CONFLICT ("storageKey") DO UPDATE SET "deleteAfter" = EXCLUDED."deleteAfter";
  RETURN NULL;
END $$;

CREATE TRIGGER "Image_queue_file_deletion" AFTER DELETE ON "Image"
  FOR EACH ROW WHEN (OLD."storageKey" IS NOT NULL) EXECUTE FUNCTION "queue_file_deletion"();
CREATE TRIGGER "Resume_queue_file_deletion" AFTER DELETE ON "Resume"
  FOR EACH ROW WHEN (OLD."storageKey" IS NOT NULL) EXECUTE FUNCTION "queue_file_deletion"();
