export const instant = false

import { connection } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { getMpesaMode } from "@/lib/payments/mpesa"
import { getPaystackMode } from "@/lib/payments/paystack"
import { getLiveKitConfig } from "@/lib/livekit"
import MonetizationPanel from "./monetization-panel"

export default async function AdminMonetizationPage() {
  await connection()

  const [settings, users, payments, recentAdminCredits] = await Promise.all([
    getAppSettings(),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        coinBalance: true,
        freeMessagesUsed: true,
        premiumUntil: true,
        profile: { select: { displayName: true } },
      },
      take: 200,
    }),
    prisma.paymentTransaction.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { displayName: true } },
          },
        },
      },
      take: 50,
    }),
    prisma.coinTransaction.findMany({
      where: { type: { in: ["ADMIN_CREDIT", "ADMIN_DEBIT"] } },
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { displayName: true } },
          },
        },
        grantedByAdmin: { select: { email: true } },
      },
      take: 30,
    }),
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Monetization &amp; Credits
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure Super Like, Boost, messaging, and Premium prices, or manually credit users when payment gateway callbacks fail.
        </p>
      </div>

      <MonetizationPanel
        gatewayStatus={{
          mpesa: getMpesaMode(),
          paystack: getPaystackMode(),
          livekit: {
            configured: getLiveKitConfig().configured,
            url: getLiveKitConfig().url || null,
          },
        }}
        initialSettings={{
          freeMessageLimit: settings.freeMessageLimit,
          messageCoinCost: settings.messageCoinCost,
          superLikeCoinCost: settings.superLikeCoinCost,
          boostCoinCost: settings.boostCoinCost,
          boostDurationMinutes: settings.boostDurationMinutes,
          callCoinsPerMinute: settings.callCoinsPerMinute,
          premiumMonthlyPriceUsd: settings.premiumMonthlyPriceUsd,
          usdToKesRate: settings.usdToKesRate,
        }}
        users={users.map((u) => ({
          id: u.id,
          email: u.email,
          displayName: u.profile?.displayName ?? null,
          coinBalance: u.coinBalance,
          freeMessagesUsed: u.freeMessagesUsed,
          premiumUntil: u.premiumUntil?.toISOString() ?? null,
        }))}
        payments={payments.map((p) => ({
          id: p.id,
          userEmail: p.user.email,
          userName: p.user.profile?.displayName ?? null,
          kind: p.kind,
          provider: p.provider,
          status: p.status,
          amountUsd: p.amountUsd,
          amountKes: p.amountKes,
          coinsGranted: p.coinsGranted,
          premiumDays: p.premiumDays,
          phoneNumber: p.phoneNumber,
          externalRef: p.externalRef,
          failureReason: p.failureReason,
          createdAt: p.createdAt.toISOString(),
        }))}
        adminCredits={recentAdminCredits.map((c) => ({
          id: c.id,
          userEmail: c.user.email,
          userName: c.user.profile?.displayName ?? null,
          adminEmail: c.grantedByAdmin?.email ?? "Admin",
          type: c.type,
          amount: c.amount,
          balanceAfter: c.balanceAfter,
          description: c.description,
          reference: c.reference,
          createdAt: c.createdAt.toISOString(),
        }))}
      />
    </div>
  )
}
