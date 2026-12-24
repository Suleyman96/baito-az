-- A one-day job is listed until its work starts, no longer up to an end date after it.
ALTER TABLE "Job" DROP CONSTRAINT "Job_end_date_one_day",
DROP CONSTRAINT "Job_end_date_after_work",
DROP CONSTRAINT "Job_one_day_expiry_limit";

-- Saved jobs follow the new rule at once. Published ones that have started leave the site now, and the next
-- archive run archives them as usual
UPDATE "Job" SET "expiresAt" = "workStart"
WHERE "employmentType" = 'ONE_DAY' AND "workStart" IS NOT NULL AND "expiresAt" IS DISTINCT FROM "workStart";

-- Checked by the database too, whatever the code does
ALTER TABLE "Job" ADD CONSTRAINT "Job_one_day_expiry_is_start" CHECK (
  "employmentType" <> 'ONE_DAY' OR "workStart" IS NULL OR "expiresAt" = "workStart"
);

-- AlterTable
ALTER TABLE "Job" DROP COLUMN "endDate";
