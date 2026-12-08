-- CreateEnum
CREATE TYPE "CoinTransactionType" AS ENUM ('PURCHASE', 'MESSAGE_SPEND', 'SUPERLIKE_SPEND', 'BOOST_SPEND', 'ADMIN_CREDIT', 'ADMIN_DEBIT', 'REFUND');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('COIN_TOPUP', 'PREMIUM_MONTHLY');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('MPESA_STK', 'CARD', 'GOOGLE_PLAY', 'SANDBOX');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'MANUALLY_CREDITED');

-- AlterTable
ALTER TABLE "AppSetting" ADD COLUMN     "boostCoinCost" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "boostDurationMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "freeMessageLimit" INTEGER NOT NULL DEFAULT 6,
ADD COLUMN     "messageCoinCost" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "premiumMonthlyPriceUsd" DOUBLE PRECISION NOT NULL DEFAULT 9.99,
ADD COLUMN     "superLikeCoinCost" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "usdToKesRate" DOUBLE PRECISION NOT NULL DEFAULT 130;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "boostedUntil" TIMESTAMP(3),
ADD COLUMN     "coinBalance" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "freeMessagesUsed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "premiumUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CoinTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "type" "CoinTransactionType" NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "grantedByAdminId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoinTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "PaymentKind" NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amountUsd" DOUBLE PRECISION NOT NULL,
    "amountKes" INTEGER,
    "coinsGranted" INTEGER NOT NULL DEFAULT 0,
    "premiumDays" INTEGER NOT NULL DEFAULT 0,
    "phoneNumber" TEXT,
    "externalRef" TEXT,
    "failureReason" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoinTransaction_userId_createdAt_idx" ON "CoinTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentTransaction_userId_createdAt_idx" ON "PaymentTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentTransaction_status_idx" ON "PaymentTransaction"("status");

-- CreateIndex
CREATE INDEX "PaymentTransaction_externalRef_idx" ON "PaymentTransaction"("externalRef");

-- AddForeignKey
ALTER TABLE "CoinTransaction" ADD CONSTRAINT "CoinTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoinTransaction" ADD CONSTRAINT "CoinTransaction_grantedByAdminId_fkey" FOREIGN KEY ("grantedByAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
