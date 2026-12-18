import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser } from "@/lib/mobile-auth"
import { getAppSettings } from "@/lib/app-settings"

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const [user, settings, latestVerification] = await Promise.all([
    prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        email: true,
        pendingEmail: true,
        role: true,
        coinBalance: true,
        freeMessagesUsed: true,
        premiumUntil: true,
        boostedUntil: true,
        createdAt: true,
        profile: {
          include: {
            photos: {
              orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
            },
          },
        },
        preference: true,
      },
    }),
    getAppSettings(),
    prisma.verificationRequest.findFirst({
      where: { userId: authUser.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, selfieUrl: true, createdAt: true },
    }),
  ])

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const now = new Date()
  const isPremium = Boolean(user.premiumUntil && user.premiumUntil > now)
  const isBoosted = Boolean(user.boostedUntil && user.boostedUntil > now)

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      pendingEmail: user.pendingEmail ?? null,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
    profile: user.profile,
    preference: user.preference,
    latestVerification,
    wallet: {
      coinBalance: user.coinBalance,
      freeMessagesUsed: user.freeMessagesUsed,
      freeMessageLimit: settings.freeMessageLimit,
      freeMessagesRemaining: Math.max(
        0,
        settings.freeMessageLimit - user.freeMessagesUsed
      ),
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
      },
    },
  })
}
