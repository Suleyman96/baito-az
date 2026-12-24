-- A job seeker can withdraw an application, and the employer is told. No existing row changes.

-- AlterEnum
ALTER TYPE "ApplicationStatus" ADD VALUE 'WITHDRAWN';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'APPLICATION_WITHDRAWN' BEFORE 'NEW_OFFER';

-- The same rule as before, naming the offer types instead: a new enum value cannot be used in the migration that adds it
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_target";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_target" CHECK (
  CASE WHEN "type" IN ('NEW_OFFER', 'OFFER_REPLY')
    THEN "offerId" IS NOT NULL AND "applicationId" IS NULL
    ELSE "applicationId" IS NOT NULL AND "offerId" IS NULL
  END
);
