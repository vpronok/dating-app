export const instant = false

import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { requireProfileOrRedirect } from "@/lib/require-profile"
import AppNav from "@/components/app-nav"
import SwipeDeck from "./swipe-deck"

export default async function DiscoverPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")
  await requireProfileOrRedirect(session.user.id)
  const isAdmin = (session.user as { role?: string }).role === "ADMIN"

  const [user, settings] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { coinBalance: true, boostedUntil: true },
    }),
    getAppSettings(),
  ])

  const now = new Date()
  const initialWallet = {
    coinBalance: user?.coinBalance ?? 0,
    isBoosted: Boolean(user?.boostedUntil && user.boostedUntil > now),
    boostedUntil: user?.boostedUntil?.toISOString() ?? null,
    superLikeCoinCost: settings.superLikeCoinCost,
    boostCoinCost: settings.boostCoinCost,
    boostDurationMinutes: settings.boostDurationMinutes,
  }

  return (
    <div className="min-h-dvh bg-gradient-to-b from-rose-50/50 via-slate-50 to-slate-100/80 text-slate-900">
      <AppNav isAdmin={isAdmin} />
      <main className="mx-auto flex max-w-5xl flex-col items-center px-3 pb-24 pt-4 sm:px-6 sm:py-6 md:pb-10">
        <SwipeDeck initialWallet={initialWallet} />
      </main>
    </div>
  )
}
