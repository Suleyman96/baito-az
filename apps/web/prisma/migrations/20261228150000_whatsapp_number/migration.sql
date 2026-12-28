-- AlterTable
ALTER TABLE "User" ADD COLUMN     "whatsappPhone" TEXT,
ADD COLUMN     "whatsappVerifiedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "User_whatsappPhone_key" ON "User"("whatsappPhone");
