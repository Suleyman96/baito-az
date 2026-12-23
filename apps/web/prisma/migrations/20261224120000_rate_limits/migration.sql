-- Limits for logins, sign-ups and password resets, counted in one step so parallel requests cannot pass together.
-- Replaces "LoginAttempt", which only held failed logins of the last 15 minutes: nothing worth keeping is lost.
-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "RateLimit_resetAt_idx" ON "RateLimit"("resetAt");

-- DropTable
DROP TABLE "LoginAttempt";
