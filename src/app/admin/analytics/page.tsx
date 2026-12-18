export const instant = false

import { connection } from "next/server"
import { prisma } from "@/lib/prisma"
import AnalyticsClient from "./analytics-client"

type BucketPoint = {
  key: string
  label: string
  revenueUsd: number
  revenueKes: number
  succeeded: number
  failed: number
  pending: number
}

function toDateKey(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`
}

function startOfUtcWeek(d: Date) {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const day = copy.getUTCDay()
  const diff = (day + 6) % 7 // Monday as week start
  copy.setUTCDate(copy.getUTCDate() - diff)
  return copy
}

function toMonthKey(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
}

export default async function AdminAnalyticsPage() {
  await connection()

  const now = new Date()
  const oneYearAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1))
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

  const [
    allPayments,
    spendGroups,
    activePremiumCount,
    totalUsersCount,
  ] = await Promise.all([
    prisma.paymentTransaction.findMany({
      where: { createdAt: { gte: oneYearAgo } },
      select: {
        userId: true,
        kind: true,
        provider: true,
        status: true,
        amountUsd: true,
        amountKes: true,
        coinsGranted: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.coinTransaction.groupBy({
      by: ["type"],
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.user.count({
      where: { premiumUntil: { gt: now } },
    }),
    prisma.user.count({
      where: { role: { not: "ADMIN" } },
    }),
  ])

  // Build Daily (14d), Weekly (12w), Monthly (12m) buckets
  const dailyMap = new Map<string, BucketPoint>()
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i))
    const key = toDateKey(d)
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    dailyMap.set(key, { key, label, revenueUsd: 0, revenueKes: 0, succeeded: 0, failed: 0, pending: 0 })
  }

  const weeklyMap = new Map<string, BucketPoint>()
  const currentWeekStart = startOfUtcWeek(now)
  for (let i = 11; i >= 0; i--) {
    const d = new Date(currentWeekStart.getTime() - i * 7 * 24 * 60 * 60 * 1000)
    const key = toDateKey(d)
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    weeklyMap.set(key, { key, label: `Wk ${label}`, revenueUsd: 0, revenueKes: 0, succeeded: 0, failed: 0, pending: 0 })
  }

  const monthlyMap = new Map<string, BucketPoint>()
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    const key = toMonthKey(d)
    const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
    monthlyMap.set(key, { key, label, revenueUsd: 0, revenueKes: 0, succeeded: 0, failed: 0, pending: 0 })
  }

  let totalRevenueUsd = 0
  let totalRevenueKes = 0
  let todayRevenueUsd = 0
  let last7dRevenueUsd = 0
  let last30dRevenueUsd = 0
  let completedCount = 0
  let failedCount = 0
  let pendingCount = 0
  let coinTopupRevenueUsd = 0
  let premiumRevenueUsd = 0
  const payingUserIds = new Set<string>()

  const providerStats = new Map<
    string,
    { provider: string; completed: number; failed: number; pending: number; revenueUsd: number; revenueKes: number }
  >()

  for (const p of allPayments) {
    const dt = new Date(p.createdAt)
    const dayBucket = dailyMap.get(toDateKey(dt))
    const weekBucket = weeklyMap.get(toDateKey(startOfUtcWeek(dt)))
    const monthBucket = monthlyMap.get(toMonthKey(dt))

    let prov = providerStats.get(p.provider)
    if (!prov) {
      prov = { provider: p.provider, completed: 0, failed: 0, pending: 0, revenueUsd: 0, revenueKes: 0 }
      providerStats.set(p.provider, prov)
    }

    if (p.status === "COMPLETED") {
      completedCount++
      totalRevenueUsd += p.amountUsd
      totalRevenueKes += p.amountKes ?? 0
      payingUserIds.add(p.userId)
      if (dt >= todayStart) todayRevenueUsd += p.amountUsd
      if (dt >= sevenDaysAgo) last7dRevenueUsd += p.amountUsd
      if (dt >= thirtyDaysAgo) last30dRevenueUsd += p.amountUsd
      if (p.kind === "PREMIUM_MONTHLY") premiumRevenueUsd += p.amountUsd
      else coinTopupRevenueUsd += p.amountUsd

      prov.completed++
      prov.revenueUsd += p.amountUsd
      prov.revenueKes += p.amountKes ?? 0

      if (dayBucket) {
        dayBucket.succeeded++
        dayBucket.revenueUsd += p.amountUsd
        dayBucket.revenueKes += p.amountKes ?? 0
      }
      if (weekBucket) {
        weekBucket.succeeded++
        weekBucket.revenueUsd += p.amountUsd
        weekBucket.revenueKes += p.amountKes ?? 0
      }
      if (monthBucket) {
        monthBucket.succeeded++
        monthBucket.revenueUsd += p.amountUsd
        monthBucket.revenueKes += p.amountKes ?? 0
      }
    } else if (p.status === "FAILED") {
      failedCount++
      prov.failed++
      if (dayBucket) dayBucket.failed++
      if (weekBucket) weekBucket.failed++
      if (monthBucket) monthBucket.failed++
    } else {
      pendingCount++
      prov.pending++
      if (dayBucket) dayBucket.pending++
      if (weekBucket) weekBucket.pending++
      if (monthBucket) monthBucket.pending++
    }
  }

  let totalCoinsIssued = 0
  let totalCoinsSpent = 0
  const spendBreakdown = [
    { key: "CALL_SPEND", label: "Voice & Video Calls", coins: 0, events: 0 },
    { key: "MESSAGE_SPEND", label: "Messages Sent", coins: 0, events: 0 },
    { key: "SUPERLIKE_SPEND", label: "Super Likes", coins: 0, events: 0 },
    { key: "BOOST_SPEND", label: "Profile Boosts", coins: 0, events: 0 },
  ]

  for (const g of spendGroups) {
    const sum = g._sum.amount ?? 0
    if (sum > 0) totalCoinsIssued += sum
    if (sum < 0) totalCoinsSpent += Math.abs(sum)
    const row = spendBreakdown.find((b) => b.key === g.type)
    if (row) {
      row.coins = Math.abs(sum)
      row.events = g._count._all
    }
  }

  const totalAttempts = completedCount + failedCount + pendingCount
  const successRate =
    completedCount + failedCount > 0
      ? Math.round((completedCount / (completedCount + failedCount)) * 1000) / 10
      : 0

  return (
    <AnalyticsClient
      summary={{
        totalRevenueUsd,
        totalRevenueKes,
        todayRevenueUsd,
        last7dRevenueUsd,
        last30dRevenueUsd,
        completedCount,
        failedCount,
        pendingCount,
        totalAttempts,
        successRate,
        activePremiumCount,
        totalUsersCount,
        payingUsersCount: payingUserIds.size,
        arppuUsd: payingUserIds.size > 0 ? totalRevenueUsd / payingUserIds.size : 0,
        coinTopupRevenueUsd,
        premiumRevenueUsd,
        totalCoinsIssued,
        totalCoinsSpent,
      }}
      daily={Array.from(dailyMap.values())}
      weekly={Array.from(weeklyMap.values())}
      monthly={Array.from(monthlyMap.values())}
      providers={Array.from(providerStats.values()).sort((a, b) => b.revenueUsd - a.revenueUsd)}
      spendBreakdown={spendBreakdown.sort((a, b) => b.coins - a.coins)}
    />
  )
}
