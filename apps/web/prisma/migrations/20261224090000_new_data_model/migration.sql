-- Saved jobs, map points, push addresses, typed notifications, mobile sessions, uploads, reports,
-- job requirements and exact available days. Nothing is deleted; existing rows are filled in below.

-- CreateEnum
CREATE TYPE "GeoSource" AS ENUM ('PIN', 'COMPANY', 'PLACE');

-- CreateEnum
CREATE TYPE "SessionKind" AS ENUM ('WEB', 'MOBILE');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('IOS', 'ANDROID');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('NEW_APPLICATION', 'APPLICATION_STATUS', 'NEW_OFFER', 'OFFER_REPLY');

-- CreateEnum
CREATE TYPE "Weekday" AS ENUM ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN');

-- CreateEnum
CREATE TYPE "UploadPurpose" AS ENUM ('AVATAR', 'JOB_IMAGE', 'PORTFOLIO', 'RESUME');

-- CreateEnum
CREATE TYPE "UploadStatus" AS ENUM ('PENDING', 'READY');

-- CreateEnum
CREATE TYPE "ReportTarget" AS ENUM ('JOB', 'USER', 'REVIEW', 'OFFER');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('SPAM', 'SCAM', 'MISLEADING', 'OFFENSIVE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- DropIndex
DROP INDEX "Notification_applicationId_key";

-- AlterTable
ALTER TABLE "District" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "geoExact" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "geoSource" "GeoSource",
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "requirements" TEXT;

-- AlterTable
ALTER TABLE "Location" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "offerId" TEXT,
ADD COLUMN     "sendKey" TEXT,
ADD COLUMN     "type" "NotificationType",
ALTER COLUMN "applicationId" DROP NOT NULL;

-- Until now the only notification was "someone applied", one per application
-- (same key as src/lib/notification-key.ts)
UPDATE "Notification" SET "type" = 'NEW_APPLICATION', "sendKey" = 'NEW_APPLICATION:' || "applicationId";
ALTER TABLE "Notification" ALTER COLUMN "sendKey" SET NOT NULL,
ALTER COLUMN "type" SET NOT NULL;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "deviceName" TEXT,
ADD COLUMN     "kind" "SessionKind" NOT NULL DEFAULT 'WEB',
ADD COLUMN     "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- The last use of older sessions is unknown; the login is the latest use we can be sure of
UPDATE "Session" SET "lastUsedAt" = "createdAt";

-- AlterTable
ALTER TABLE "WorkerProfile" ADD COLUMN     "availableDays" "Weekday"[];

-- The same days the weekday/weekend answers stand for
UPDATE "WorkerProfile" SET "availableDays" =
  (CASE WHEN "availableWeekdays" THEN ARRAY['MON', 'TUE', 'WED', 'THU', 'FRI']::"Weekday"[] ELSE ARRAY[]::"Weekday"[] END)
  || (CASE WHEN "availableWeekends" THEN ARRAY['SAT', 'SUN']::"Weekday"[] ELSE ARRAY[]::"Weekday"[] END);

-- CreateTable
CREATE TABLE "DevicePushToken" (
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "locale" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DevicePushToken_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "SavedJob" (
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedJob_pkey" PRIMARY KEY ("userId","jobId")
);

-- CreateTable
CREATE TABLE "Upload" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "purpose" "UploadPurpose" NOT NULL,
    "status" "UploadStatus" NOT NULL DEFAULT 'PENDING',
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Upload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT,
    "targetType" "ReportTarget" NOT NULL,
    "jobId" TEXT,
    "reportedUserId" TEXT,
    "reviewId" TEXT,
    "offerId" TEXT,
    "reason" "ReportReason" NOT NULL,
    "details" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DevicePushToken_userId_idx" ON "DevicePushToken"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "DevicePushToken_sessionId_userId_key" ON "DevicePushToken"("sessionId", "userId");

-- CreateIndex
CREATE INDEX "SavedJob_userId_createdAt_idx" ON "SavedJob"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SavedJob_jobId_idx" ON "SavedJob"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "Upload_storageKey_key" ON "Upload"("storageKey");

-- CreateIndex
CREATE INDEX "Upload_userId_idx" ON "Upload"("userId");

-- CreateIndex
CREATE INDEX "Upload_expiresAt_idx" ON "Upload"("expiresAt");

-- CreateIndex
CREATE INDEX "Report_reporterId_idx" ON "Report"("reporterId");

-- CreateIndex
CREATE INDEX "Report_status_createdAt_idx" ON "Report"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Report_jobId_reporterId_key" ON "Report"("jobId", "reporterId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_reportedUserId_reporterId_key" ON "Report"("reportedUserId", "reporterId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_reviewId_reporterId_key" ON "Report"("reviewId", "reporterId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_offerId_reporterId_key" ON "Report"("offerId", "reporterId");

-- CreateIndex
CREATE INDEX "Job_status_latitude_longitude_idx" ON "Job"("status", "latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_sendKey_key" ON "Notification"("sendKey");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_applicationId_idx" ON "Notification"("applicationId");

-- CreateIndex
CREATE INDEX "Notification_offerId_idx" ON "Notification"("offerId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_id_userId_key" ON "Session"("id", "userId");

-- AddForeignKey
ALTER TABLE "DevicePushToken" ADD CONSTRAINT "DevicePushToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DevicePushToken" ADD CONSTRAINT "DevicePushToken_sessionId_userId_fkey" FOREIGN KEY ("sessionId", "userId") REFERENCES "Session"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedJob" ADD CONSTRAINT "SavedJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedJob" ADD CONSTRAINT "SavedJob_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "JobOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Upload" ADD CONSTRAINT "Upload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "JobOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rules the database itself enforces, whatever code writes the row

-- A point has both numbers or none, inside the valid range
ALTER TABLE "District" ADD CONSTRAINT "District_point" CHECK (
  num_nonnulls("latitude", "longitude") IN (0, 2) AND "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180
);
ALTER TABLE "Location" ADD CONSTRAINT "Location_point" CHECK (
  num_nonnulls("latitude", "longitude") IN (0, 2) AND "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180
);
ALTER TABLE "Job" ADD CONSTRAINT "Job_point" CHECK (
  num_nonnulls("latitude", "longitude", "geoSource") IN (0, 3) AND "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180
);
-- Only a pin or the company's point can be exact, never the centre of a place
ALTER TABLE "Job" ADD CONSTRAINT "Job_exact_point" CHECK (NOT "geoExact" OR ("geoSource" IS NOT NULL AND "geoSource" <> 'PLACE'));
-- An approximate pin or company point is stored rounded to 2 decimals (src/lib/geo.ts), so the exact
-- place of a private person's job can never be saved by mistake
ALTER TABLE "Job" ADD CONSTRAINT "Job_approximate_point_rounded" CHECK (
  "geoExact" OR "geoSource" IS NULL OR "geoSource" = 'PLACE'
  OR ("latitude"::numeric = round("latitude"::numeric, 2) AND "longitude"::numeric = round("longitude"::numeric, 2))
);

-- A notification points at what its type is about, and at nothing else
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_target" CHECK (
  CASE WHEN "type" IN ('NEW_APPLICATION', 'APPLICATION_STATUS')
    THEN "applicationId" IS NOT NULL AND "offerId" IS NULL
    ELSE "offerId" IS NOT NULL AND "applicationId" IS NULL
  END
);

ALTER TABLE "Upload" ADD CONSTRAINT "Upload_size_positive" CHECK ("size" > 0);

-- A report links only to its own kind of target (the link is empty once the target is deleted)
ALTER TABLE "Report" ADD CONSTRAINT "Report_target" CHECK (
  ("jobId" IS NULL OR "targetType" = 'JOB')
  AND ("reportedUserId" IS NULL OR "targetType" = 'USER')
  AND ("reviewId" IS NULL OR "targetType" = 'REVIEW')
  AND ("offerId" IS NULL OR "targetType" = 'OFFER')
);
ALTER TABLE "Report" ADD CONSTRAINT "Report_not_self" CHECK ("reporterId" <> "reportedUserId");
ALTER TABLE "Report" ADD CONSTRAINT "Report_handled" CHECK (("status" = 'OPEN') = ("handledAt" IS NULL));
