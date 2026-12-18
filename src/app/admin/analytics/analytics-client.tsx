"use client"

import { useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  DollarSign,
  TrendingUp,
  Users,
} from "lucide-react"

type BucketPoint = {
  key: string
  label: string
  revenueUsd: number
  revenueKes: number
  succeeded: number
  failed: number
  pending: number
}

type ProviderStat = {
  provider: string
  completed: number
  failed: number
  pending: number
  revenueUsd: number
  revenueKes: number
}

type SpendItem = {
  key: string
  label: string
  coins: number
  events: number
}

type Summary = {
  totalRevenueUsd: number
  totalRevenueKes: number
  todayRevenueUsd: number
  last7dRevenueUsd: number
  last30dRevenueUsd: number
  completedCount: number
  failedCount: number
  pendingCount: number
  totalAttempts: number
  successRate: number
  activePremiumCount: number
  totalUsersCount: number
  payingUsersCount: number
  arppuUsd: number
  coinTopupRevenueUsd: number
  premiumRevenueUsd: number
  totalCoinsIssued: number
  totalCoinsSpent: number
}

const PROVIDER_LABELS: Record<string, string> = {
  MPESA_STK: "M-Pesa (Kenya)",
  GOOGLE_PLAY: "Google Play",
  CARD: "Card / Paystack",
  SANDBOX: "Dev Sandbox",
}

export default function AnalyticsClient({
  summary,
  daily,
  weekly,
  monthly,
  providers,
  spendBreakdown,
}: {
  summary: Summary
  daily: BucketPoint[]
  weekly: BucketPoint[]
  monthly: BucketPoint[]
  providers: ProviderStat[]
  spendBreakdown: SpendItem[]
}) {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily")
  const [metric, setMetric] = useState<"revenue" | "recharges">("revenue")
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const series =
    period === "daily" ? daily : period === "weekly" ? weekly : monthly

  const maxValue = Math.max(
    1,
    ...series.map((p) =>
      metric === "revenue" ? p.revenueUsd : p.succeeded + p.failed
    )
  )

  const periodRevenueUsd = series.reduce((acc, p) => acc + p.revenueUsd, 0)
  const periodSucceeded = series.reduce((acc, p) => acc + p.succeeded, 0)
  const periodFailed = series.reduce((acc, p) => acc + p.failed, 0)
  const maxSpendCoins = Math.max(1, ...spendBreakdown.map((s) => s.coins))

  const conversionRate =
    summary.totalUsersCount > 0
      ? ((summary.payingUsersCount / summary.totalUsersCount) * 100).toFixed(1)
      : "0.0"

  const hoveredPoint = hoveredIdx != null ? series[hoveredIdx] : null

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Monetization Analytics &amp; Progress
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Daily, weekly, and monthly revenue, recharge success vs. failure rates, and credit consumption.
          </p>
        </div>
        <Link
          href="/admin/monetization"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <span>Pricing &amp; Dispute Statements</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Revenue (12m)
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <DollarSign className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">
            ${summary.totalRevenueUsd.toFixed(2)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Today: <strong className="text-slate-700">${summary.todayRevenueUsd.toFixed(2)}</strong> · 7d:{" "}
            <strong className="text-slate-700">${summary.last7dRevenueUsd.toFixed(2)}</strong> · 30d:{" "}
            <strong className="text-slate-700">${summary.last30dRevenueUsd.toFixed(2)}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Recharge Outcomes
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {summary.successRate}%
            </span>
            <span className="text-xs font-medium text-slate-500">success rate</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {summary.completedCount} succeeded
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              {summary.failedCount} failed
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-amber-600">
              <Clock className="h-3.5 w-3.5" />
              {summary.pendingCount} pending
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Paying Users &amp; ARPPU
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {summary.payingUsersCount}
            </span>
            <span className="text-xs text-slate-500">
              ({conversionRate}% of {summary.totalUsersCount} users)
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            ARPPU: <strong className="text-slate-700">${summary.arppuUsd.toFixed(2)}</strong> · Active Premium:{" "}
            <strong className="text-amber-600">{summary.activePremiumCount}</strong>
          </p>
        </div>
      </div>

      {/* Interactive Revenue / Recharges Chart */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-pink-500" />
              <h2 className="text-base font-bold text-slate-900">
                {metric === "revenue" ? "Revenue Trend ($ USD)" : "Successful vs. Failed Recharges"}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Selected window: <strong>${periodRevenueUsd.toFixed(2)}</strong> ·{" "}
              <span className="text-emerald-600 font-semibold">{periodSucceeded} succeeded</span> ·{" "}
              <span className="text-rose-600 font-semibold">{periodFailed} failed</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {(
                [
                  ["revenue", "Revenue"],
                  ["recharges", "Success / Failed"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMetric(key)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    metric === key
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {(
                [
                  ["daily", "Daily"],
                  ["weekly", "Weekly"],
                  ["monthly", "Monthly"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setPeriod(key)
                    setHoveredIdx(null)
                  }}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    period === key
                      ? "bg-pink-500 text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Hover Detail Bar */}
        <div className="mt-4 flex min-h-8 items-center justify-between rounded-xl bg-slate-50 px-3.5 py-1.5 text-xs">
          {hoveredPoint ? (
            <>
              <span className="font-bold text-slate-900">{hoveredPoint.label}</span>
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-semibold text-emerald-600">
                  Revenue: ${hoveredPoint.revenueUsd.toFixed(2)}
                </span>
                <span className="text-emerald-600">
                  Succeeded: <strong>{hoveredPoint.succeeded}</strong>
                </span>
                <span className="text-rose-600">
                  Failed: <strong>{hoveredPoint.failed}</strong>
                </span>
                {hoveredPoint.pending > 0 && (
                  <span className="text-amber-600">
                    Pending: <strong>{hoveredPoint.pending}</strong>
                  </span>
                )}
              </div>
            </>
          ) : (
            <span className="text-slate-500">
              Hover or tap any bar below to inspect period revenue and recharge counts.
            </span>
          )}
        </div>

        {/* Bar Chart */}
        <div className="mt-5 flex h-56 items-end gap-1.5 sm:gap-2.5">
          {series.map((point, idx) => {
            const isHovered = hoveredIdx === idx
            if (metric === "revenue") {
              const pct = Math.max(
                point.revenueUsd > 0 ? 4 : 0,
                Math.round((point.revenueUsd / maxValue) * 100)
              )
              return (
                <button
                  key={point.key}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx)}
                  className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[10px] font-semibold text-slate-500 opacity-0 transition group-hover:opacity-100">
                    {point.revenueUsd > 0 ? `$${point.revenueUsd.toFixed(0)}` : ""}
                  </span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full rounded-t-lg transition-all ${
                        isHovered
                          ? "bg-emerald-400"
                          : point.revenueUsd > 0
                            ? "bg-emerald-500"
                            : "h-[2px] bg-slate-200"
                      }`}
                    />
                  </div>
                  <span className="w-full truncate text-center text-[10px] font-medium text-slate-500">
                    {point.label}
                  </span>
                </button>
              )
            }

            const okPct = Math.round((point.succeeded / maxValue) * 100)
            const failPct = Math.round((point.failed / maxValue) * 100)
            return (
              <button
                key={point.key}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              >
                <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                  <div
                    style={{ height: `${point.succeeded > 0 ? Math.max(4, okPct) : 0}%` }}
                    className="w-1/2 rounded-t-md bg-emerald-500 transition-all"
                    title={`${point.succeeded} succeeded`}
                  />
                  <div
                    style={{ height: `${point.failed > 0 ? Math.max(4, failPct) : 0}%` }}
                    className="w-1/2 rounded-t-md bg-rose-500 transition-all"
                    title={`${point.failed} failed`}
                  />
                </div>
                <span className="w-full truncate text-center text-[10px] font-medium text-slate-500">
                  {point.label}
                </span>
              </button>
            )
          })}
        </div>

        {metric === "recharges" && (
          <div className="mt-3 flex items-center justify-end gap-4 text-[11px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Successful
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              Failed
            </span>
          </div>
        )}
      </section>

      {/* Bottom 2-Column Breakdown: Gateways + Coin Usage & Product Mix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Gateway Breakdown */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            Payment Gateway Performance
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Success rate and revenue across M-Pesa, Google Play, and Card gateways.
          </p>

          {providers.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No payment gateway activity yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="pb-2 font-semibold">Gateway</th>
                    <th className="pb-2 text-right font-semibold">OK</th>
                    <th className="pb-2 text-right font-semibold">Failed</th>
                    <th className="pb-2 text-right font-semibold">Rate</th>
                    <th className="pb-2 text-right font-semibold">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {providers.map((p) => {
                    const decided = p.completed + p.failed
                    const rate = decided > 0 ? Math.round((p.completed / decided) * 100) : 0
                    return (
                      <tr key={p.provider}>
                        <td className="py-2.5 font-semibold text-slate-900">
                          {PROVIDER_LABELS[p.provider] ?? p.provider}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-emerald-600">
                          {p.completed}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-rose-600">
                          {p.failed}
                        </td>
                        <td className="py-2.5 text-right text-slate-600">{rate}%</td>
                        <td className="py-2.5 text-right font-bold text-slate-900">
                          ${p.revenueUsd.toFixed(2)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Product Revenue Split */}
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                <span>Coin Credit Packs</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                ${summary.coinTopupRevenueUsd.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Crown className="h-3.5 w-3.5 text-amber-500" />
                <span>Monthly Premium</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                ${summary.premiumRevenueUsd.toFixed(2)}
              </div>
            </div>
          </div>
        </section>

        {/* Coin Consumption Breakdown (Admin-Only Visibility) */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            Credit Consumption Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Total coins issued: <strong>{summary.totalCoinsIssued.toLocaleString()}</strong> · Total coins spent:{" "}
            <strong>{summary.totalCoinsSpent.toLocaleString()}</strong>
          </p>

          <div className="mt-4 space-y-3.5">
            {spendBreakdown.map((item) => {
              const pct = Math.round((item.coins / maxSpendCoins) * 100)
              return (
                <div key={item.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{item.label}</span>
                    <span className="text-slate-500">
                      <strong className="text-slate-900">
                        {item.coins.toLocaleString()} coins
                      </strong>{" "}
                      ({item.events.toLocaleString()} tx)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${item.coins > 0 ? Math.max(4, pct) : 0}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500"
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
