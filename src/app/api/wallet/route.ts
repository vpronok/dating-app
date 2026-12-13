import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { isSandboxPaymentsEnabled } from "@/lib/monetization"
import { isMpesaConfigured } from "@/lib/payments/mpesa"
import { isPaystackConfigured } from "@/lib/payments/paystack"

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const userId = authUser.id

  const [user, settings, recentTransactions, recentPayments] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        coinBalance: true,
        freeMessagesUsed: true,
        premiumUntil: true,
        boostedUntil: true,
      },
    }),
    getAppSettings(),
    prisma.coinTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.paymentTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ])

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const now = new Date()
  const isPremium = Boolean(user.premiumUntil && user.premiumUntil > now)
  const isBoosted = Boolean(user.boostedUntil && user.boostedUntil > now)
  const freeMessagesRemaining = Math.max(
    0,
    settings.freeMessageLimit - user.freeMessagesUsed
  )

  return NextResponse.json({
    coinBalance: user.coinBalance,
    freeMessagesUsed: user.freeMessagesUsed,
    freeMessageLimit: settings.freeMessageLimit,
    freeMessagesRemaining,
    isPremium,
    premiumUntil: user.premiumUntil?.toISOString() ?? null,
    isBoosted,
    boostedUntil: user.boostedUntil?.toISOString() ?? null,
    pricing: {
      messageCoinCost: settings.messageCoinCost,
      superLikeCoinCost: settings.superLikeCoinCost,
      boostCoinCost: settings.boostCoinCost,
      boostDurationMinutes: settings.boostDurationMinutes,
      callCoinsPerMinute: settings.callCoinsPerMinute,
      premiumMonthlyPriceUsd: settings.premiumMonthlyPriceUsd,
      usdToKesRate: settings.usdToKesRate,
    },
    gateways: {
      sandboxEnabled: isSandboxPaymentsEnabled(),
      mpesaConfigured: isMpesaConfigured(),
      paystackConfigured: isPaystackConfigured(),
    },
    recentTransactions,
    recentPayments,
  })
}
