-- An accepted job offer can be cancelled by either side, and the other is told. No existing row changes

-- AlterEnum
ALTER TYPE "OfferStatus" ADD VALUE 'CANCELLED';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'OFFER_CANCELLED';
