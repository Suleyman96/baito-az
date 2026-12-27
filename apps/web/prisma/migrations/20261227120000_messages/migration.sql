-- Messages between an employer and the people they hired. Only adds: the version before works with it too.
-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "messageText" TEXT;

-- CreateIndex
CREATE INDEX "Application_userId_idx" ON "Application"("userId");

-- CreateTable
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "seekerId" TEXT NOT NULL,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    "employerReadSeq" INTEGER NOT NULL DEFAULT 0,
    "seekerReadSeq" INTEGER NOT NULL DEFAULT 0,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "fromEmployer" BOOLEAN NOT NULL,
    "text" TEXT,
    "clientKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Conversation_seekerId_idx" ON "Conversation"("seekerId");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_employerId_seekerId_key" ON "Conversation"("employerId", "seekerId");

-- CreateIndex
CREATE UNIQUE INDEX "Message_conversationId_seq_key" ON "Message"("conversationId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "Message_conversationId_fromEmployer_clientKey_key" ON "Message"("conversationId", "fromEmployer", "clientKey");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_seekerId_fkey" FOREIGN KEY ("seekerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_people" CHECK ("employerId" <> "seekerId");
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_read" CHECK (
  "lastSeq" >= 0 AND "employerReadSeq" BETWEEN 0 AND "lastSeq" AND "seekerReadSeq" BETWEEN 0 AND "lastSeq"
);
ALTER TABLE "Message" ADD CONSTRAINT "Message_seq" CHECK ("seq" > 0);
