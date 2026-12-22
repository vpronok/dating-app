-- AlterTable: update default Monthly Premium price to $19.99 USD
ALTER TABLE "AppSetting" ALTER COLUMN "premiumMonthlyPriceUsd" SET DEFAULT 19.99;

-- Update existing singleton row if still on the previous default ($9.99)
UPDATE "AppSetting"
SET "premiumMonthlyPriceUsd" = 19.99
WHERE "id" = 'singleton' AND "premiumMonthlyPriceUsd" = 9.99;
