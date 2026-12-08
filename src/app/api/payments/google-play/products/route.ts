import { NextResponse } from "next/server"
import { getAppSettings } from "@/lib/app-settings"
import { isSandboxPaymentsEnabled } from "@/lib/monetization"
import {
  GOOGLE_PLAY_PRODUCTS,
  isGooglePlayConfigured,
} from "@/lib/payments/google-play"

export async function GET() {
  const settings = await getAppSettings()

  const products = GOOGLE_PLAY_PRODUCTS.map((p) =>
    p.kind === "PREMIUM_MONTHLY"
      ? { ...p, amountUsd: settings.premiumMonthlyPriceUsd }
      : p
  )

  return NextResponse.json({
    products,
    googlePlayConfigured: isGooglePlayConfigured(),
    sandboxEnabled: isSandboxPaymentsEnabled(),
  })
}
