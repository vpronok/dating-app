-- AlterEnum
ALTER TYPE "CoinTransactionType" ADD VALUE 'CALL_SPEND';

-- AlterTable
ALTER TABLE "AppSetting" ADD COLUMN     "callCoinsPerMinute" INTEGER NOT NULL DEFAULT 10;

-- AlterTable
ALTER TABLE "Preference" ADD COLUMN     "videoCallQuality" TEXT NOT NULL DEFAULT 'DATA_SAVER';
