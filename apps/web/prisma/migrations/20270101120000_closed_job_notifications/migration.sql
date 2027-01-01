-- To job seekers: a job they applied to was closed before its employer answered. No existing row changes.
-- The check "Notification_target" already wants a job for every type it does not name

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'JOB_CLOSED';
