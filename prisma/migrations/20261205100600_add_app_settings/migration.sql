-- CreateEnum
CREATE TYPE "PhotoApprovalMode" AS ENUM ('AUTO_APPROVE', 'MANUAL_REVIEW');

-- CreateTable
CREATE TABLE "AppSetting" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "photoApprovalMode" "PhotoApprovalMode" NOT NULL DEFAULT 'AUTO_APPROVE',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("id")
);
