-- The employer chooses how applicants reach them. Existing jobs show a phone, as before.

-- CreateEnum
CREATE TYPE "ContactMethod" AS ENUM ('PHONE', 'WHATSAPP', 'SITE_ONLY');

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "contactMethod" "ContactMethod" NOT NULL DEFAULT 'PHONE';

-- A job that takes applications only through the site has no number that could be shown by mistake
ALTER TABLE "Job" ADD CONSTRAINT "Job_site_only_has_no_phone" CHECK ("contactMethod" <> 'SITE_ONLY' OR "contactPhone" IS NULL);
