-- Notifications about archived jobs, and what sending push messages needs. No existing row changes.

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'JOB_ARCHIVED';

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "jobId" TEXT,
ADD COLUMN     "pushedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PushTicket" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PushTicket_token_idx" ON "PushTicket"("token");

-- CreateIndex
CREATE INDEX "PushTicket_createdAt_idx" ON "PushTicket"("createdAt");

-- CreateIndex
CREATE INDEX "Notification_jobId_idx" ON "Notification"("jobId");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushTicket" ADD CONSTRAINT "PushTicket_token_fkey" FOREIGN KEY ("token") REFERENCES "DevicePushToken"("token") ON DELETE CASCADE ON UPDATE CASCADE;

-- A notification points at what its type is about, and at nothing else. The new type is the "else":
-- a new enum value cannot be named in the migration that adds it
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_target";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_target" CHECK (
  num_nonnulls("applicationId", "offerId", "jobId") = 1
  AND CASE
    WHEN "type" IN ('NEW_APPLICATION', 'APPLICATION_STATUS', 'APPLICATION_WITHDRAWN') THEN "applicationId" IS NOT NULL
    WHEN "type" IN ('NEW_OFFER', 'OFFER_REPLY') THEN "offerId" IS NOT NULL
    ELSE "jobId" IS NOT NULL
  END
);
