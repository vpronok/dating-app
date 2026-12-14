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
  Plus,
  Smartphone,
  Star,
  X,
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

type CreditOptionId =
  | "pack_1.5"
  | "pack_5"
  | "pack_10"
  | "pack_15"
  | "pack_20"
  | "pack_25"
  | "premium_monthly"
  | "custom"

const PACK_PRESETS: Array<{
  id: Exclude<CreditOptionId, "premium_monthly" | "custom">
  amountUsd: number
  badge?: string
}> = [
  { id: "pack_1.5", amountUsd: 1.5 },
  { id: "pack_5", amountUsd: 5 },
  { id: "pack_10", amountUsd: 10, badge: "Popular" },
  { id: "pack_15", amountUsd: 15 },
  { id: "pack_20", amountUsd: 20, badge: "Best rate" },
  { id: "pack_25", amountUsd: 25 },
]

export default function WalletClient({
  initialData,
  paymentReturn = null,
}: {
  initialData: WalletData
  paymentReturn?: string | null
}) {
  const router = useRouter()
  const [wallet, setWallet] = useState<WalletData>(initialData)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [selectedOption, setSelectedOption] =
    useState<CreditOptionId>("pack_5")
  const [customAmountInput, setCustomAmountInput] = useState("10")
  const [method, setMethod] = useState<"MPESA_STK" | "CARD" | "SANDBOX">(
    initialData.gateways.mpesaConfigured
      ? "MPESA_STK"
      : initialData.gateways.paystackConfigured
        ? "CARD"
        : initialData.gateways.sandboxEnabled
          ? "SANDBOX"
          : "MPESA_STK"
  )
  const [phone, setPhone] = useState("")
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
          text: "Payment confirmed! Your credit balance has been updated.",
        }
      : paymentReturn === "failed"
        ? {
            type: "error",
            text: "Payment could not be verified. If you were charged, contact support or ask an admin to verify & credit your payment.",
          }
        : null
  )
  const [historyTab, setHistoryTab] = useState<"ledger" | "payments">("ledger")

  const rate = wallet.pricing.usdToKesRate
  const premiumUsd = wallet.pricing.premiumMonthlyPriceUsd
  const premiumKes = Math.max(1, Math.round(premiumUsd * rate))

  const selectedUsd = useMemo(() => {
    if (selectedOption === "premium_monthly") return premiumUsd
    if (selectedOption === "custom") return Number(customAmountInput)
    const preset = PACK_PRESETS.find((p) => p.id === selectedOption)
    return preset?.amountUsd ?? 5
  }, [selectedOption, customAmountInput, premiumUsd])

  const selectedQuote = useMemo(() => {
    if (selectedOption === "premium_monthly") return null
    return calculateCoinPurchase(selectedUsd)
  }, [selectedOption, selectedUsd])

  const selectedKes = Math.max(
    1,
    Math.round(
      (selectedOption === "premium_monthly"
        ? premiumUsd
        : selectedQuote?.amountUsd ?? 0) * rate
    )
  )

  async function refreshWallet() {
    const res = await fetch("/api/wallet")
    if (res.ok) {
      const data = await res.json()
      setWallet(data)
    }
    router.refresh()
  }

  // Prevent background page scroll while Buy credit sheet is open
  useEffect(() => {
    if (!sheetOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [sheetOpen])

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
              text: statusData.message ?? "M-Pesa payment confirmed! Credit added.",
            })
            setSheetOpen(false)
            await refreshWallet()
            return
          }
          if (statusData.status === "FAILED") {
            stopPolling()
            setFeedback({
              type: "error",
              text:
                statusData.message ?? "M-Pesa payment failed or was cancelled.",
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

  async function submitCheckout() {
    setFeedback(null)
    const kind: "COIN_TOPUP" | "PREMIUM_MONTHLY" =
      selectedOption === "premium_monthly" ? "PREMIUM_MONTHLY" : "COIN_TOPUP"

    if (kind === "COIN_TOPUP" && !selectedQuote) {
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
          amountUsd: kind === "COIN_TOPUP" ? selectedQuote?.amountUsd : undefined,
          method,
          phoneNumber: method === "MPESA_STK" ? phone.trim() : undefined,
          simulateInstant:
            method === "SANDBOX" && wallet.gateways.sandboxEnabled
              ? true
              : undefined,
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
        if (data.status === "COMPLETED") {
          setSheetOpen(false)
        } else if (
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
        setFeedback({
          type: "error",
          text: data.error ?? "Could not activate boost.",
        })
      } else {
        setFeedback({
          type: "success",
          text: `Profile Boost active for ${data.durationMinutes} minutes!`,
        })
        await refreshWallet()
      }
    } catch {
      setFeedback({ type: "error", text: "Network error activating boost." })
    } finally {
      setBoostBusy(false)
    }
  }

  function openRecharge(preset: CreditOptionId = "pack_5") {
    setFeedback(null)
    setSelectedOption(preset)
    setSheetOpen(true)
  }

  const ctaLabel = (() => {
    if (busy) return "Processing…"
    if (pollingPaymentId) return "Waiting for M-Pesa PIN…"
    if (method === "MPESA_STK") {
      return `Go to M-Pesa payment · KSh ${selectedKes.toLocaleString()}`
    }
    if (method === "CARD") {
      return `Go to Card payment · $${selectedUsd.toFixed(2)}`
    }
    return `Complete Sandbox payment · $${selectedUsd.toFixed(2)}`
  })()

  return (
    <div className="space-y-6">
      {/* Main-page feedback banner (when sheet is closed) */}
      {!sheetOpen && feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-sky-200 bg-sky-50 text-sky-900"
          }`}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">{feedback.text}</p>
        </div>
      )}

      {/* Clean Credit Overview Card */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Available Credit
            </p>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <Coins className="h-7 w-7 text-amber-500" />
              <span className="text-4xl font-extrabold tracking-tight text-slate-900">
                {wallet.coinBalance}
              </span>
              <span className="text-sm font-medium text-slate-500">coins</span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              {wallet.isPremium ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
                  <Crown className="h-3.5 w-3.5" />
                  Premium active until{" "}
                  {wallet.premiumUntil
                    ? new Date(wallet.premiumUntil).toLocaleDateString()
                    : "soon"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                  <MessageCircle className="h-3.5 w-3.5 text-pink-500" />
                  {wallet.freeMessagesRemaining} / {wallet.freeMessageLimit}{" "}
                  free messages left
                </span>
              )}
              {wallet.isBoosted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 font-semibold text-violet-700">
                  <Zap className="h-3.5 w-3.5" />
                  Boost active
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openRecharge("pack_5")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-xs transition hover:bg-emerald-400 active:scale-[0.99]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Recharge
            </button>
            {!wallet.isPremium && (
              <button
                type="button"
                onClick={() => openRecharge("premium_monthly")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
              >
                <Crown className="h-4 w-4 text-amber-500" />
                Go Premium
              </button>
            )}
          </div>
        </div>

        {/* Slim pricing guide */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-3">
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <MessageCircle className="h-4 w-4 shrink-0 text-pink-500" />
            <span>
              Messages:{" "}
              <strong className="text-slate-900">
                {wallet.pricing.messageCoinCost} coin
              </strong>{" "}
              after {wallet.freeMessageLimit} free
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <Star className="h-4 w-4 shrink-0 text-sky-500" />
            <span>
              Super Like:{" "}
              <strong className="text-slate-900">
                {wallet.pricing.superLikeCoinCost} coins
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <Zap className="h-4 w-4 shrink-0 text-violet-500" />
            <span>
              Profile Boost:{" "}
              <strong className="text-slate-900">
                {wallet.pricing.boostCoinCost} coins
              </strong>{" "}
              / {wallet.pricing.boostDurationMinutes}m
            </span>
          </div>
        </div>
      </section>

      {/* Compact Profile Boost Card */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {wallet.isBoosted ? "Profile Boost Active" : "Boost Your Profile"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Appear first in Discover for {wallet.pricing.boostDurationMinutes}{" "}
              minutes ({wallet.pricing.boostCoinCost} coins).
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={boostBusy}
          onClick={activateBoost}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-violet-700 disabled:opacity-60"
        >
          <Zap className="h-3.5 w-3.5" />
          {boostBusy
            ? "Activating…"
            : wallet.isBoosted
              ? "Extend Boost"
              : `Boost (${wallet.pricing.boostCoinCost} coins)`}
        </button>
      </section>

      {/* Clean Activity & Payment History */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">Activity</h2>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setHistoryTab("ledger")}
              className={`rounded-md px-3 py-1 transition ${
                historyTab === "ledger"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Credit Ledger
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab("payments")}
              className={`rounded-md px-3 py-1 transition ${
                historyTab === "payments"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Payments
            </button>
          </div>
        </div>

        {historyTab === "ledger" ? (
          wallet.recentTransactions.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-400">
              No credit activity yet. Click Recharge to add credit.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {wallet.recentTransactions.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {t.description}
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(t.createdAt).toLocaleString()} · Balance:{" "}
                      {t.balanceAfter}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-bold ${
                      t.amount >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {t.amount >= 0 ? `+${t.amount}` : t.amount}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : wallet.recentPayments.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-400">
            No payments recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {wallet.recentPayments.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {p.kind === "PREMIUM_MONTHLY"
                      ? `Monthly Premium (${p.premiumDays}d)`
                      : `${p.coinsGranted} Coins Credit`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {p.provider} · ${p.amountUsd.toFixed(2)}
                    {p.amountKes ? ` (KSh ${p.amountKes.toLocaleString()})` : ""}{" "}
                    · {new Date(p.createdAt).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    p.status === "COMPLETED"
                      ? "bg-emerald-50 text-emerald-700"
                      : p.status === "PENDING"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {p.status === "PENDING" && <Clock className="h-3 w-3" />}
                  {p.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Pull-Up "Buy credit" Modal / Bottom Sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy && !pollingPaymentId) {
              setSheetOpen(false)
            }
          }}
        >
          <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:rounded-3xl dark:border-zinc-800 dark:bg-[#121417] dark:text-zinc-100">
            {/* Sheet Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
              <h2 className="text-lg font-bold tracking-tight">Buy credit</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSheetOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Credit Radio Options */}
            <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
              {PACK_PRESETS.map((pack) => {
                const q = calculateCoinPurchase(pack.amountUsd)
                if (!q) return null
                const kes = Math.max(1, Math.round(pack.amountUsd * rate))
                const selected = selectedOption === pack.id
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setSelectedOption(pack.id)}
                    className={`flex w-full items-start gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition ${
                      selected
                        ? "border-emerald-500 bg-emerald-50/40 dark:border-emerald-500/80 dark:bg-[#1d2320]"
                        : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-zinc-800 dark:bg-[#1c1f24] dark:hover:border-zinc-700"
                    }`}
                  >
                    {/* Radio Indicator */}
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                        selected
                          ? "border-emerald-500"
                          : "border-slate-400 dark:border-zinc-500"
                      }`}
                    >
                      {selected && (
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          ${pack.amountUsd.toFixed(2)} Credit · {q.coins} Coins
                        </span>
                        {pack.badge && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            {pack.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                        Adds {q.coins} coins (${pack.amountUsd.toFixed(2)}) to
                        your account for KSh {kes.toLocaleString()}
                      </p>
                    </div>
                  </button>
                )
              })}

              {/* Monthly Premium Option */}
              <button
                type="button"
                onClick={() => setSelectedOption("premium_monthly")}
                className={`flex w-full items-start gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition ${
                  selectedOption === "premium_monthly"
                    ? "border-emerald-500 bg-emerald-50/40 dark:border-emerald-500/80 dark:bg-[#1d2320]"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-zinc-800 dark:bg-[#1c1f24] dark:hover:border-zinc-700"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                    selectedOption === "premium_monthly"
                      ? "border-emerald-500"
                      : "border-slate-400 dark:border-zinc-500"
                  }`}
                >
                  {selectedOption === "premium_monthly" && (
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      <Crown className="h-3.5 w-3.5 text-amber-500" />
                      ${premiumUsd.toFixed(2)} Monthly Premium
                    </span>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                      Unlimited
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                    Unlimited messaging &amp; calls for 30 days for KSh{" "}
                    {premiumKes.toLocaleString()}
                  </p>
                </div>
              </button>

              {/* Custom Amount Option */}
              <div
                onClick={() => setSelectedOption("custom")}
                className={`cursor-pointer rounded-2xl border px-4 py-3.5 transition ${
                  selectedOption === "custom"
                    ? "border-emerald-500 bg-emerald-50/40 dark:border-emerald-500/80 dark:bg-[#1d2320]"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-zinc-800 dark:bg-[#1c1f24] dark:hover:border-zinc-700"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                      selectedOption === "custom"
                        ? "border-emerald-500"
                        : "border-slate-400 dark:border-zinc-500"
                    }`}
                  >
                    {selectedOption === "custom" && (
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      Custom Credit (${MIN_RECHARGE_USD.toFixed(2)} – $
                      {MAX_RECHARGE_USD.toFixed(2)})
                    </span>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                      Choose any USD amount with automatic tiered coin pricing
                    </p>
                    {selectedOption === "custom" && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="relative w-32">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                            $
                          </span>
                          <input
                            type="number"
                            step="0.5"
                            min={MIN_RECHARGE_USD}
                            max={MAX_RECHARGE_USD}
                            value={customAmountInput}
                            onChange={(e) =>
                              setCustomAmountInput(e.target.value)
                            }
                            onClick={(e) => e.stopPropagation()}
                            className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-7 pr-2.5 text-sm font-semibold outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                          />
                        </div>
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          {selectedQuote
                            ? `${selectedQuote.coins} coins · KSh ${selectedKes.toLocaleString()}`
                            : `Enter $${MIN_RECHARGE_USD.toFixed(2)}–$${MAX_RECHARGE_USD.toFixed(2)}`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <p className="pt-1 text-right text-xs text-slate-500 dark:text-zinc-400">
                *Includes payment fees.
              </p>
            </div>

            {/* Sticky Bottom Payment Gateway Footer */}
            <div className="space-y-3 border-t border-slate-200 bg-white px-4 pb-4 pt-3 dark:border-zinc-800 dark:bg-[#121417]">
              {/* Gateway Selector Pills */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMethod("MPESA_STK")}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                    method === "MPESA_STK"
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-zinc-800 dark:bg-[#1c1f24] dark:text-zinc-300"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  M-Pesa
                </button>
                <button
                  type="button"
                  onClick={() => setMethod("CARD")}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                    method === "CARD"
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-zinc-800 dark:bg-[#1c1f24] dark:text-zinc-300"
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Card
                </button>
                {wallet.gateways.sandboxEnabled && (
                  <button
                    type="button"
                    onClick={() => setMethod("SANDBOX")}
                    className={`flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      method === "SANDBOX"
                        ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-800 dark:bg-[#1c1f24] dark:text-zinc-300"
                    }`}
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Dev
                  </button>
                )}
              </div>

              {/* Inline M-Pesa Phone Input */}
              {method === "MPESA_STK" && (
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="M-Pesa phone number (e.g. 0712345678)"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:bg-white dark:border-zinc-700 dark:bg-[#1c1f24] dark:text-white dark:placeholder-zinc-500"
                />
              )}

              {/* Sheet Feedback / STK Push Status */}
              {feedback && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    feedback.type === "success"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : feedback.type === "error"
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {/* Primary Green CTA Button (matching reference screenshot) */}
              <button
                type="button"
                disabled={busy || Boolean(pollingPaymentId)}
                onClick={submitCheckout}
                className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-60"
              >
                {ctaLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
