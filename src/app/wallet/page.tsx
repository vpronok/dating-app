export const instant = false

import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { isSandboxPaymentsEnabled } from "@/lib/monetization"
import { isMpesaConfigured } from "@/lib/payments/mpesa"
import { isPaystackConfigured } from "@/lib/payments/paystack"
import { requireProfileOrRedirect } from "@/lib/require-profile"
import AppNav from "@/components/app-nav"
import WalletClient from "./wallet-client"

export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")
  const userId = session.user.id
  await requireProfileOrRedirect(userId)
  const isAdmin = (session.user as { role?: string }).role === "ADMIN"
  const { payment: paymentReturn } = await searchParams

  const [user, settings, transactions, payments] = await Promise.all([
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

  if (!user) redirect("/login")

  const now = new Date()
  const initialData = {
    coinBalance: user.coinBalance,
    freeMessagesUsed: user.freeMessagesUsed,
    freeMessageLimit: settings.freeMessageLimit,
    freeMessagesRemaining: Math.max(
      0,
      settings.freeMessageLimit - user.freeMessagesUsed
    ),
    isPremium: Boolean(user.premiumUntil && user.premiumUntil > now),
    premiumUntil: user.premiumUntil?.toISOString() ?? null,
    isBoosted: Boolean(user.boostedUntil && user.boostedUntil > now),
    boostedUntil: user.boostedUntil?.toISOString() ?? null,
    pricing: {
      messageCoinCost: settings.messageCoinCost,
      superLikeCoinCost: settings.superLikeCoinCost,
      boostCoinCost: settings.boostCoinCost,
      boostDurationMinutes: settings.boostDurationMinutes,
      premiumMonthlyPriceUsd: settings.premiumMonthlyPriceUsd,
      usdToKesRate: settings.usdToKesRate,
    },
    gateways: {
      sandboxEnabled: isSandboxPaymentsEnabled(),
      mpesaConfigured: isMpesaConfigured(),
      paystackConfigured: isPaystackConfigured(),
    },
    recentTransactions: transactions.map((t) => ({
      id: t.id,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      type: t.type,
      description: t.description,
      reference: t.reference,
      createdAt: t.createdAt.toISOString(),
    })),
    recentPayments: payments.map((p) => ({
      id: p.id,
      kind: p.kind,
      provider: p.provider,
      status: p.status,
      amountUsd: p.amountUsd,
      amountKes: p.amountKes,
      coinsGranted: p.coinsGranted,
      premiumDays: p.premiumDays,
      externalRef: p.externalRef,
      createdAt: p.createdAt.toISOString(),
    })),
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <AppNav isAdmin={isAdmin} />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Wallet &amp; Upgrades
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Top up coins for messaging, Super Likes, and Boosts, or unlock unlimited messaging with Monthly Premium.
          </p>
        </div>

        <WalletClient
          initialData={initialData}
          paymentReturn={paymentReturn ?? null}
        />
      </main>
    </div>
  )
}
