"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Crown,
  FlaskConical,
  MessageCircle,
  Smartphone,
  Star,
  Zap,
} from "lucide-react"
import {
  calculateCoinPurchase,
  MAX_RECHARGE_USD,
  MIN_RECHARGE_USD,
} from "@/lib/monetization"

type WalletData = {
  coinBalance: number
  freeMessagesUsed: number
  freeMessageLimit: number
  freeMessagesRemaining: number
  isPremium: boolean
  premiumUntil: string | null
  isBoosted: boolean
  boostedUntil: string | null
  pricing: {
    messageCoinCost: number
    superLikeCoinCost: number
    boostCoinCost: number
    boostDurationMinutes: number
    premiumMonthlyPriceUsd: number
    usdToKesRate: number
  }
  gateways: {
    sandboxEnabled: boolean
    mpesaConfigured: boolean
    paystackConfigured: boolean
  }
  recentTransactions: Array<{
    id: string
    amount: number
    balanceAfter: number
    type: string
    description: string
    reference: string | null
    createdAt: string
  }>
  recentPayments: Array<{
    id: string
    kind: string
    provider: string
    status: string
    amountUsd: number
    amountKes: number | null
    coinsGranted: number
    premiumDays: number
    externalRef: string | null
    createdAt: string
  }>
}

const PRESET_AMOUNTS = [1.5, 3, 5, 10, 15, 25]

export default function WalletClient({
  initialData,
  paymentReturn = null,
}: {
  initialData: WalletData
  paymentReturn?: string | null
}) {
  const router = useRouter()
  const [wallet, setWallet] = useState<WalletData>(initialData)
  const [amountInput, setAmountInput] = useState("10")
  const [method, setMethod] = useState<"MPESA_STK" | "CARD" | "SANDBOX">(
    "MPESA_STK"
  )
  const [phone, setPhone] = useState("")
  const [simulateInstant, setSimulateInstant] = useState(
    initialData.gateways.sandboxEnabled &&
      !initialData.gateways.mpesaConfigured &&
      !initialData.gateways.paystackConfigured
  )
  const [busy, setBusy] = useState(false)
  const [pollingPaymentId, setPollingPaymentId] = useState<string | null>(null)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [boostBusy, setBoostBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "success" | "info" | "error"
    text: string
  } | null>(
    paymentReturn === "success"
      ? {
          type: "success",
          text: "Payment confirmed! Your balance has been updated.",
        }
      : paymentReturn === "failed"
        ? {
            type: "error",
            text: "Payment could not be verified. If you were charged, contact support or have an admin verify & credit your payment.",
          }
        : null
  )
  const [historyTab, setHistoryTab] = useState<"ledger" | "payments">("ledger")

  const parsedAmount = Number(amountInput)
  const quote = useMemo(
    () => calculateCoinPurchase(parsedAmount),
    [parsedAmount]
  )

  const kesAmount = quote
    ? Math.max(1, Math.round(quote.amountUsd * wallet.pricing.usdToKesRate))
    : 0
  const premiumKes = Math.max(
    1,
    Math.round(wallet.pricing.premiumMonthlyPriceUsd * wallet.pricing.usdToKesRate)
  )

  async function refreshWallet() {
    const res = await fetch("/api/wallet")
    if (res.ok) {
      const data = await res.json()
      setWallet(data)
    }
    router.refresh()
  }

  useEffect(() => {
    if (!pollingPaymentId) return
    let attempts = 0
    const maxAttempts = 20 // 60 seconds total

    const stopPolling = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
      setPollingPaymentId(null)
    }

    pollTimerRef.current = setInterval(async () => {
      attempts += 1
      try {
        const res = await fetch(
          `/api/payments/mpesa/status?paymentId=${encodeURIComponent(pollingPaymentId)}`
        )
        if (res.ok) {
          const statusData = await res.json()
          if (statusData.status === "COMPLETED") {
            stopPolling()
            setFeedback({
              type: "success",
              text: statusData.message ?? "M-Pesa payment confirmed!",
            })
            await refreshWallet()
            return
          }
          if (statusData.status === "FAILED") {
            stopPolling()
            setFeedback({
              type: "error",
              text: statusData.message ?? "M-Pesa payment failed or was cancelled.",
            })
            await refreshWallet()
            return
          }
        }
      } catch {
        // retry on transient network glitch
      }

      if (attempts >= maxAttempts) {
        stopPolling()
        setFeedback({
          type: "info",
          text: "Still waiting on M-Pesa confirmation. If you completed payment on your phone, refresh in a moment or ask an admin to verify it.",
        })
        await refreshWallet()
      }
    }, 3000)

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pollingPaymentId])

  async function checkout(kind: "COIN_TOPUP" | "PREMIUM_MONTHLY") {
    setFeedback(null)
    if (kind === "COIN_TOPUP" && !quote) {
      setFeedback({
        type: "error",
        text: `Please enter an amount between $${MIN_RECHARGE_USD.toFixed(2)} and $${MAX_RECHARGE_USD.toFixed(2)}.`,
      })
      return
    }
    if (method === "MPESA_STK" && !phone.trim()) {
      setFeedback({
        type: "error",
        text: "Please enter your M-Pesa phone number (e.g. 0712345678).",
      })
      return
    }

    setBusy(true)
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          amountUsd: kind === "COIN_TOPUP" ? quote?.amountUsd : undefined,
          method,
          phoneNumber: method === "MPESA_STK" ? phone.trim() : undefined,
          simulateInstant:
            wallet.gateways.sandboxEnabled && simulateInstant ? true : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Checkout failed.",
        })
      } else if (data.status === "REDIRECT" && data.authorizationUrl) {
        window.location.href = data.authorizationUrl
        return
      } else {
        setFeedback({
          type: data.status === "COMPLETED" ? "success" : "info",
          text: data.message ?? "Payment submitted.",
        })
        if (
          data.status === "PENDING" &&
          method === "MPESA_STK" &&
          wallet.gateways.mpesaConfigured &&
          data.payment?.id
        ) {
          setPollingPaymentId(data.payment.id)
        }
        await refreshWallet()
      }
    } catch {
      setFeedback({ type: "error", text: "Network error during checkout." })
    } finally {
      setBusy(false)
    }
  }

  async function activateBoost() {
    setFeedback(null)
    setBoostBusy(true)
    try {
      const res = await fetch("/api/boost", { method: "POST" })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error ?? "Could not activate boost." })
      } else {
        setFeedback({
          type: "success",
          text: `Profile Boost active for ${wallet.pricing.boostDurationMinutes} minutes!`,
        })
        await refreshWallet()
      }
    } finally {
      setBoostBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Status Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Coin Balance */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Coin Balance
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Coins className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">
            {wallet.coinBalance.toLocaleString()}
          </div>
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5">
              <MessageCircle className="h-3 w-3" />
              {wallet.pricing.messageCoinCost} coin / msg
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5">
              <Star className="h-3 w-3 text-sky-500" />
              {wallet.pricing.superLikeCoinCost} coins / Super Like
            </span>
          </div>
        </div>

        {/* Messaging Status / Premium */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Messaging Plan
            </span>
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                wallet.isPremium
                  ? "bg-pink-50 text-pink-600"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {wallet.isPremium ? (
                <Crown className="h-5 w-5" />
              ) : (
                <MessageCircle className="h-5 w-5" />
              )}
            </span>
          </div>
          {wallet.isPremium ? (
            <>
              <div className="mt-2 text-xl font-bold text-pink-600">
                Premium Active
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Unlimited messaging until{" "}
                {wallet.premiumUntil
                  ? new Date(wallet.premiumUntil).toLocaleDateString()
                  : "active"}
              </p>
            </>
          ) : (
            <>
              <div className="mt-2 text-xl font-bold text-slate-900">
                {wallet.freeMessagesRemaining} / {wallet.freeMessageLimit} free left
              </div>
              <p className="mt-1 text-xs text-slate-500">
                After free messages, sending costs {wallet.pricing.messageCoinCost}{" "}
                coin or upgrade to Premium.
              </p>
            </>
          )}
        </div>

        {/* Profile Boost */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Profile Boost
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Zap className="h-5 w-5" />
            </span>
          </div>
          {wallet.isBoosted ? (
            <>
              <div className="mt-2 text-xl font-bold text-violet-600">
                Boost Active
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Priority placement until{" "}
                {wallet.boostedUntil
                  ? new Date(wallet.boostedUntil).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "active"}
              </p>
            </>
          ) : (
            <>
              <div className="mt-2 text-sm font-medium text-slate-700">
                Top of Discover for {wallet.pricing.boostDurationMinutes} min
              </div>
              <button
                type="button"
                disabled={boostBusy}
                onClick={activateBoost}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-50"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>
                  {boostBusy
                    ? "Activating…"
                    : `Boost now (${wallet.pricing.boostCoinCost} coins)`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "info"
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <Clock className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Checkout Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Coin Top-up Card */}
        <section className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Buy Coins</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Choose any amount from $1.50 to $25.00 — larger recharges unlock lower per-coin rates.
            </p>
          </div>

          {/* Pricing Tiers */}
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              {
                range: "$1.50 – $5.00",
                rate: "$0.15 / coin",
                active: quote?.unitPriceUsd === 0.15,
              },
              {
                range: "$5.01 – $15.00",
                rate: "$0.10 / coin",
                badge: "Save 33%",
                active: quote?.unitPriceUsd === 0.1,
              },
              {
                range: "$15.01 – $25.00",
                rate: "$0.06 / coin",
                badge: "Save 60%",
                active: quote?.unitPriceUsd === 0.06,
              },
            ].map((tier) => (
              <div
                key={tier.range}
                className={`rounded-xl border p-2.5 transition ${
                  tier.active
                    ? "border-pink-500 bg-pink-50/70 ring-1 ring-pink-500"
                    : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500">
                  {tier.range}
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-900 sm:text-sm">
                  {tier.rate}
                </div>
                {tier.badge && (
                  <span className="mt-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {tier.badge}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Preset Amounts */}
          <div className="flex flex-wrap gap-2">
            {PRESET_AMOUNTS.map((amt) => {
              const selected = Number(amountInput) === amt
              return (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountInput(String(amt))}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-slate-900 text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  ${amt.toFixed(amt % 1 === 0 ? 0 : 2)}
                </button>
              )
            })}
          </div>

          {/* Custom Amount Input + Slider */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="coinAmount"
                className="text-sm font-medium text-slate-700"
              >
                Recharge amount (USD)
              </label>
              <div className="relative w-32">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                  $
                </span>
                <input
                  id="coinAmount"
                  type="number"
                  min={MIN_RECHARGE_USD}
                  max={MAX_RECHARGE_USD}
                  step="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-7 pr-3 text-right text-sm font-semibold text-slate-900 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
                />
              </div>
            </div>

            <input
              type="range"
              min={MIN_RECHARGE_USD}
              max={MAX_RECHARGE_USD}
              step="0.5"
              value={
                Number.isFinite(parsedAmount)
                  ? Math.min(Math.max(parsedAmount, MIN_RECHARGE_USD), MAX_RECHARGE_USD)
                  : 10
              }
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full accent-pink-500"
            />
          </div>

          {/* Live Quote Summary */}
          <div className="rounded-xl border border-pink-200/80 bg-pink-50/50 p-4">
            {quote ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-pink-700">
                    {quote.tierName}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-2xl font-extrabold text-slate-900">
                    <Coins className="h-5 w-5 text-amber-500" />
                    <span>{quote.coins.toLocaleString()} coins</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold text-slate-900">
                    ${quote.amountUsd.toFixed(2)}
                  </div>
                  <div className="text-xs text-slate-500">
                    ≈ KES {kesAmount.toLocaleString()}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm font-medium text-red-600">
                Enter an amount between $1.50 and $25.00.
              </p>
            )}
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <span className="block text-sm font-medium text-slate-700">
              Payment method
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setMethod("MPESA_STK")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  method === "MPESA_STK"
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Smartphone className="h-4 w-4" />
                <span>M-Pesa STK</span>
              </button>

              <button
                type="button"
                onClick={() => setMethod("CARD")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  method === "CARD"
                    ? "border-pink-500 bg-pink-50 text-pink-700 ring-1 ring-pink-500"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <CreditCard className="h-4 w-4" />
                <span>Card</span>
              </button>

              {wallet.gateways.sandboxEnabled && (
                <button
                  type="button"
                  onClick={() => setMethod("SANDBOX")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    method === "SANDBOX"
                      ? "border-violet-500 bg-violet-50 text-violet-700 ring-1 ring-violet-500"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <FlaskConical className="h-4 w-4" />
                  <span>Dev Sandbox</span>
                </button>
              )}
            </div>

            {method === "MPESA_STK" && (
              <div>
                <label
                  htmlFor="mpesaPhone"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  M-Pesa Phone Number (Kenya)
                </label>
                <input
                  id="mpesaPhone"
                  type="tel"
                  placeholder="0712 345 678 or 254712345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                />
              </div>
            )}

            {wallet.gateways.sandboxEnabled && method !== "SANDBOX" && (
              <label className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={simulateInstant}
                  onChange={(e) => setSimulateInstant(e.target.checked)}
                  className="rounded border-slate-300 text-pink-500"
                />
                <span>
                  Dev Sandbox: simulate instant confirmation (uncheck to create a{" "}
                  <strong className="font-semibold">PENDING</strong> payment for admin recovery testing)
                </span>
              </label>
            )}

            <button
              type="button"
              disabled={busy || !quote}
              onClick={() => checkout("COIN_TOPUP")}
              className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
            >
              {busy
                ? "Processing…"
                : quote
                  ? `Buy ${quote.coins} Coins — $${quote.amountUsd.toFixed(2)}`
                  : "Select valid amount"}
            </button>
          </div>
        </section>

        {/* Monthly Premium Card */}
        <section className="space-y-4 rounded-2xl border border-pink-200 bg-gradient-to-b from-white to-pink-50/40 p-5 shadow-xs sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-pink-100 px-3 py-1 text-xs font-semibold text-pink-700">
              <Crown className="h-3.5 w-3.5" />
              Monthly Premium
            </span>
            {wallet.isPremium && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Active
              </span>
            )}
          </div>

          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-slate-900">
                ${wallet.pricing.premiumMonthlyPriceUsd.toFixed(2)}
              </span>
              <span className="text-sm text-slate-500">/ 30 days</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              ≈ KES {premiumKes.toLocaleString()} via M-Pesa
            </p>
          </div>

          <ul className="space-y-2.5 text-sm text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-pink-500" />
              <span>
                <strong>Unlimited messaging</strong> across all matches without
                spending coins
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-pink-500" />
              <span>
                Keep your coin balance purely for Super Likes and Profile Boosts
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-pink-500" />
              <span>
                Extends seamlessly by +30 days if you renew early
              </span>
            </li>
          </ul>

          <button
            type="button"
            disabled={busy}
            onClick={() => checkout("PREMIUM_MONTHLY")}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
          >
            <Crown className="h-4 w-4 text-amber-400" />
            <span>
              {busy
                ? "Processing…"
                : wallet.isPremium
                  ? "Extend Premium (+30 days)"
                  : `Upgrade to Premium — $${wallet.pricing.premiumMonthlyPriceUsd.toFixed(2)}`}
            </span>
          </button>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Uses the selected payment method ({method.replace("_", " ")}). On
            Android, top-ups and upgrades will be handled via Google Play Billing.
          </p>
        </section>
      </div>

      {/* History Section */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">Activity</h2>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setHistoryTab("ledger")}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                historyTab === "ledger"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Coin Ledger ({wallet.recentTransactions.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab("payments")}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                historyTab === "payments"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Payments ({wallet.recentPayments.length})
            </button>
          </div>
        </div>

        {historyTab === "ledger" ? (
          wallet.recentTransactions.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              No coin transactions yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2 pr-4">Description</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4 text-right">Coins</th>
                    <th className="py-2 pr-4 text-right">Balance</th>
                    <th className="py-2 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wallet.recentTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-4 font-medium text-slate-800">
                        {tx.description}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                          {tx.type}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-right font-semibold ${
                          tx.amount > 0
                            ? "text-emerald-600"
                            : tx.amount < 0
                              ? "text-slate-700"
                              : "text-pink-600"
                        }`}
                      >
                        {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                      </td>
                      <td className="py-2.5 pr-4 text-right text-slate-500">
                        {tx.balanceAfter}
                      </td>
                      <td className="py-2.5 text-right text-xs text-slate-400">
                        {new Date(tx.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : wallet.recentPayments.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            No payments recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                  <th className="py-2 pr-4">Item</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wallet.recentPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-800">
                      {p.kind === "COIN_TOPUP"
                        ? `${p.coinsGranted} Coins`
                        : `Monthly Premium (${p.premiumDays}d)`}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-500">
                      {p.provider}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      ${p.amountUsd.toFixed(2)}
                      {p.amountKes ? ` (KES ${p.amountKes.toLocaleString()})` : ""}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          p.status === "COMPLETED" ||
                          p.status === "MANUALLY_CREDITED"
                            ? "bg-emerald-50 text-emerald-700"
                            : p.status === "FAILED"
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-xs text-slate-400">
                      {new Date(p.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
