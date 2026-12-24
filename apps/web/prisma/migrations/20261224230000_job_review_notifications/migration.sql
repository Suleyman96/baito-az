-- Notifications about reviewed jobs, and when a job seeker was last emailed about an answer. No existing row changes.
-- The check "Notification_target" already wants a job for every type it does not name

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'JOB_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'JOB_REJECTED';

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "answerEmailedAt" TIMESTAMP(3);
