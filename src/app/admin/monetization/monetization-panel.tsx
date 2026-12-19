"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  CreditCard,
  Crown,
  Gift,
  Save,
  ShieldCheck,
  Sliders,
  Smartphone,
  Video,
} from "lucide-react"
import DisputeStatementPanel from "./dispute-statement-panel"

type GatewayStatus = {
  mpesa: {
    configured: boolean
    env: "sandbox" | "production"
    transactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline"
    shortcode: string | null
    partyB: string | null
  }
  paystack: {
    configured: boolean
    mode: "test" | "live" | "unconfigured"
    currency: string
  }
  livekit: {
    configured: boolean
    url: string | null
  }
}

type Settings = {
  freeMessageLimit: number
  messageCoinCost: number
  superLikeCoinCost: number
  boostCoinCost: number
  boostDurationMinutes: number
  callCoinsPerMinute: number
  premiumMonthlyPriceUsd: number
  usdToKesRate: number
}

type UserOption = {
  id: string
  email: string
  displayName: string | null
  coinBalance: number
  freeMessagesUsed: number
  premiumUntil: string | null
}

type PaymentRow = {
  id: string
  userEmail: string
  userName: string | null
  kind: string
  provider: string
  status: string
  amountUsd: number
  amountKes: number | null
  coinsGranted: number
  premiumDays: number
  phoneNumber: string | null
  externalRef: string | null
  failureReason: string | null
  createdAt: string
}

type AdminCreditRow = {
  id: string
  userEmail: string
  userName: string | null
  adminEmail: string
  type: string
  amount: number
  balanceAfter: number
  description: string
  reference: string | null
  createdAt: string
}

export default function MonetizationPanel({
  gatewayStatus,
  initialSettings,
  users,
  payments,
  adminCredits,
}: {
  gatewayStatus: GatewayStatus
  initialSettings: Settings
  users: UserOption[]
  payments: PaymentRow[]
  adminCredits: AdminCreditRow[]
}) {
  const router = useRouter()

  // Pricing form state
  const [settings, setSettings] = useState<Settings>(initialSettings)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsMsg, setSettingsMsg] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  // Manual credit form state
  const [selectedUserId, setSelectedUserId] = useState(users[0]?.id ?? "")
  const [creditAction, setCreditAction] = useState<
    "GRANT_COINS" | "DEDUCT_COINS" | "GRANT_PREMIUM"
  >("GRANT_COINS")
  const [coinsAmount, setCoinsAmount] = useState("50")
  const [premiumDays, setPremiumDays] = useState("30")
  const [reference, setReference] = useState("")
  const [reason, setReason] = useState("")
  const [creditBusy, setCreditBusy] = useState(false)
  const [creditMsg, setCreditMsg] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  // Payment manual recovery state
  const [recoveringId, setRecoveringId] = useState<string | null>(null)
  const [paymentsExpanded, setPaymentsExpanded] = useState(false)
  const [auditExpanded, setAuditExpanded] = useState(false)
  const pendingOrFailedCount = payments.filter(
    (p) => p.status === "PENDING" || p.status === "FAILED"
  ).length

  async function savePricing(e: React.FormEvent) {
    e.preventDefault()
    setSavingSettings(true)
    setSettingsMsg(null)
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          freeMessageLimit: Number(settings.freeMessageLimit),
          messageCoinCost: Number(settings.messageCoinCost),
          superLikeCoinCost: Number(settings.superLikeCoinCost),
          boostCoinCost: Number(settings.boostCoinCost),
          boostDurationMinutes: Number(settings.boostDurationMinutes),
          callCoinsPerMinute: Number(settings.callCoinsPerMinute),
          premiumMonthlyPriceUsd: Number(settings.premiumMonthlyPriceUsd),
          usdToKesRate: Number(settings.usdToKesRate),
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setSettingsMsg({ type: "success", text: "Pricing settings updated!" })
        router.refresh()
      } else {
        setSettingsMsg({
          type: "error",
          text: data.error ?? "Could not save settings.",
        })
      }
    } finally {
      setSavingSettings(false)
    }
  }

  async function submitManualCredit(e: React.FormEvent) {
    e.preventDefault()
    setCreditMsg(null)
    if (!selectedUserId) {
      setCreditMsg({ type: "error", text: "Select a user first." })
      return
    }
    if (reason.trim().length < 2) {
      setCreditMsg({
        type: "error",
        text: "Please enter a brief reason (e.g. Verified M-Pesa receipt).",
      })
      return
    }

    setCreditBusy(true)
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUserId,
          action: creditAction,
          coins:
            creditAction === "GRANT_PREMIUM" ? undefined : Number(coinsAmount),
          premiumDays:
            creditAction === "GRANT_PREMIUM" ? Number(premiumDays) : undefined,
          reference: reference.trim() || undefined,
          reason: reason.trim(),
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setCreditMsg({
          type: "success",
          text:
            creditAction === "GRANT_COINS"
              ? `Credited ${coinsAmount} coins (new balance: ${data.coinBalance}).`
              : creditAction === "DEDUCT_COINS"
                ? `Deducted ${coinsAmount} coins (new balance: ${data.coinBalance}).`
                : `Granted ${premiumDays} days of Premium!`,
        })
        setReference("")
        setReason("")
        router.refresh()
      } else {
        setCreditMsg({
          type: "error",
          text: data.error ?? "Manual credit failed.",
        })
      }
    } finally {
      setCreditBusy(false)
    }
  }

  async function recoverPayment(payment: PaymentRow) {
    const receipt = prompt(
      `Verify & manually credit ${
        payment.kind === "COIN_TOPUP"
          ? `${payment.coinsGranted} coins`
          : `${payment.premiumDays}d Premium`
      } to ${payment.userEmail}.\n\nEnter verified M-Pesa/Card receipt code (optional):`,
      payment.externalRef ?? ""
    )
    if (receipt === null) return

    setRecoveringId(payment.id)
    try {
      const res = await fetch(`/api/admin/payments/${payment.id}/credit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          externalRef: receipt.trim() || undefined,
          reason: receipt.trim()
            ? `Manually verified receipt ${receipt.trim()} by admin`
            : "Manually verified & credited by admin",
        }),
      })
      if (res.ok) {
        router.refresh()
      } else {
        const data = await res.json().catch(() => ({}))
        alert(data.error ?? "Could not credit payment.")
      }
    } finally {
      setRecoveringId(null)
    }
  }

  const selectedUser = users.find((u) => u.id === selectedUserId)

  return (
    <div className="space-y-6">
      {/* Payment Gateways Configuration Status (.env) */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Payment Gateway Keys (.env)
            </h2>
            <p className="text-xs text-slate-500">
              Secret API keys live in <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">.env</code> (see <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">.env.example</code>) — restart Next.js after updating keys.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                M-Pesa Daraja (Paybill / Till)
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  gatewayStatus.mpesa.configured
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {gatewayStatus.mpesa.configured
                  ? `Connected (${gatewayStatus.mpesa.env})`
                  : "Not configured"}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Type:{" "}
              <code className="font-mono">
                {gatewayStatus.mpesa.transactionType === "CustomerBuyGoodsOnline"
                  ? "Buy Goods Till"
                  : "Paybill"}
              </code>
              {gatewayStatus.mpesa.partyB && (
                <>
                  {" · "}Shortcode/Till:{" "}
                  <code className="font-mono">{gatewayStatus.mpesa.partyB}</code>
                </>
              )}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Callback path: <code className="font-mono">/api/payments/mpesa/callback</code>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                <CreditCard className="h-4 w-4 text-pink-600" />
                Paystack (Card / M-Pesa Checkout)
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  gatewayStatus.paystack.configured
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {gatewayStatus.paystack.configured
                  ? `Connected (${gatewayStatus.paystack.mode})`
                  : "Not configured"}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Env var: <code className="font-mono">PAYSTACK_SECRET_KEY</code> · Currency:{" "}
              <code className="font-mono">{gatewayStatus.paystack.currency}</code>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Webhook path: <code className="font-mono">/api/payments/paystack/webhook</code>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Video className="h-4 w-4 text-violet-600" />
                LiveKit (Voice &amp; Video Calls)
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  gatewayStatus.livekit.configured
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {gatewayStatus.livekit.configured ? "Connected" : "Not configured"}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Env vars: <code className="font-mono">LIVEKIT_URL / API_KEY / API_SECRET</code>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              No recording · Free for Premium · {settings.callCoinsPerMinute} coins/min standard
            </p>
          </div>
        </div>
      </section>

      {/* Top Row: Pricing Config + Direct Manual Credits */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Pricing Controls */}
        <form
          onSubmit={savePricing}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
              <Sliders className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Pricing &amp; Quota Controls
              </h2>
              <p className="text-xs text-slate-500">
                Changes apply immediately across Discover, Chat, and Wallet.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-700">
              Super Like price (coins)
              <input
                type="number"
                min={0}
                max={500}
                value={settings.superLikeCoinCost}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    superLikeCoinCost: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Profile Boost price (coins)
              <input
                type="number"
                min={0}
                max={1000}
                value={settings.boostCoinCost}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    boostCoinCost: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Boost duration (minutes)
              <input
                type="number"
                min={5}
                max={1440}
                value={settings.boostDurationMinutes}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    boostDurationMinutes: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Free messages per account
              <input
                type="number"
                min={0}
                max={1000}
                value={settings.freeMessageLimit}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    freeMessageLimit: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Message cost after free limit (coins)
              <input
                type="number"
                min={0}
                max={100}
                value={settings.messageCoinCost}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    messageCoinCost: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Voice &amp; Video call (coins / min · free for Premium)
              <input
                type="number"
                min={0}
                max={500}
                value={settings.callCoinsPerMinute}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    callCoinsPerMinute: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Monthly Premium price (USD)
              <input
                type="number"
                min={0.5}
                max={500}
                step="0.01"
                value={settings.premiumMonthlyPriceUsd}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    premiumMonthlyPriceUsd: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
              USD to KES conversion rate (for M-Pesa STK Push)
              <input
                type="number"
                min={1}
                max={1000}
                step="0.5"
                value={settings.usdToKesRate}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    usdToKesRate: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>

          {settingsMsg && (
            <div
              className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
                settingsMsg.type === "success"
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {settingsMsg.text}
            </div>
          )}

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{savingSettings ? "Saving…" : "Save pricing settings"}</span>
          </button>
        </form>

        {/* Manual Direct Credits Card */}
        <form
          onSubmit={submitManualCredit}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Gift className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Grant or Adjust User Credits
              </h2>
              <p className="text-xs text-slate-500">
                Manually credit coins or Premium when a payment wasn&apos;t captured automatically.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Select user
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName ? `${u.displayName} (${u.email})` : u.email} —{" "}
                    {u.coinBalance} coins
                  </option>
                ))}
              </select>
            </label>
            {selectedUser && (
              <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5">
                  <Coins className="h-3 w-3 text-amber-500" />
                  Balance: {selectedUser.coinBalance} coins
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5">
                  Free msgs used: {selectedUser.freeMessagesUsed}
                </span>
                {selectedUser.premiumUntil &&
                  new Date(selectedUser.premiumUntil) > new Date() && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2.5 py-0.5 font-medium text-pink-700">
                      <Crown className="h-3 w-3" />
                      Premium until{" "}
                      {new Date(selectedUser.premiumUntil).toLocaleDateString()}
                    </span>
                  )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["GRANT_COINS", "Grant Coins"],
                ["GRANT_PREMIUM", "Grant Premium"],
                ["DEDUCT_COINS", "Deduct Coins"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCreditAction(val)}
                className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                  creditAction === val
                    ? "border-pink-500 bg-pink-50 text-pink-700 ring-1 ring-pink-500"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {creditAction === "GRANT_PREMIUM" ? (
              <label className="block text-xs font-medium text-slate-700">
                Premium duration (days)
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={premiumDays}
                  onChange={(e) => setPremiumDays(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </label>
            ) : (
              <label className="block text-xs font-medium text-slate-700">
                Coin amount
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={coinsAmount}
                  onChange={(e) => setCoinsAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </label>
            )}

            <label className="block text-xs font-medium text-slate-700">
              Payment / M-Pesa receipt ref (optional)
              <input
                type="text"
                placeholder="e.g. SJK48291AB"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            Reason / audit note
            <input
              type="text"
              required
              placeholder="e.g. Verified M-Pesa payment manually after missed callback"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>

          {creditMsg && (
            <div
              className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
                creditMsg.type === "success"
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {creditMsg.text}
            </div>
          )}

          <button
            type="submit"
            disabled={creditBusy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{creditBusy ? "Applying…" : "Apply credit adjustment"}</span>
          </button>
        </form>
      </div>

      {/* Recent Payments Table (Expandable / Collapsible with 1-Click Manual Recovery) */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <button
          type="button"
          onClick={() => setPaymentsExpanded((v) => !v)}
          aria-expanded={paymentsExpanded}
          className="flex w-full items-center justify-between gap-3 p-5 text-left transition hover:bg-slate-50/70"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Recent Payment Attempts &amp; Gateway Recovery
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {payments.length}
              </span>
              {pendingOrFailedCount > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {pendingOrFailedCount} pending/failed
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Any Pending or Failed M-Pesa / Card payment can be verified and manually credited right here.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
            <span>{paymentsExpanded ? "Collapse" : "Expand"}</span>
            {paymentsExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {paymentsExpanded && (
          <div className="border-t border-slate-100 px-5 pb-5 pt-3">
            {payments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                No payment transactions recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                      <th className="py-2.5 pr-4">User</th>
                      <th className="py-2.5 pr-4">Item</th>
                      <th className="py-2.5 pr-4">Gateway</th>
                      <th className="py-2.5 pr-4">Amount</th>
                      <th className="py-2.5 pr-4">Ref / Phone</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => {
                      const canRecover =
                        p.status === "PENDING" || p.status === "FAILED"
                      return (
                        <tr key={p.id}>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-slate-900">
                              {p.userName ?? p.userEmail}
                            </div>
                            <div className="text-xs text-slate-400">
                              {p.userEmail}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-slate-700">
                            {p.kind === "COIN_TOPUP"
                              ? `${p.coinsGranted} Coins`
                              : `Premium (${p.premiumDays}d)`}
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-500">
                            {p.provider}
                          </td>
                          <td className="py-3 pr-4 text-slate-700">
                            ${p.amountUsd.toFixed(2)}
                            {p.amountKes && (
                              <div className="text-[11px] text-slate-400">
                                KES {p.amountKes.toLocaleString()}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-500">
                            {p.externalRef ?? p.phoneNumber ?? "—"}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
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
                          <td className="py-3 text-right">
                            {canRecover ? (
                              <button
                                type="button"
                                disabled={recoveringId === p.id}
                                onClick={() => recoverPayment(p)}
                                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>
                                  {recoveringId === p.id
                                    ? "Crediting…"
                                    : "Verify & Credit"}
                                </span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Done</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Dispute Resolution: User Credit Deductions & Statement Emailer */}
      <DisputeStatementPanel users={users} />

      {/* Manual Credit Audit Log (Expandable / Collapsible) */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <button
          type="button"
          onClick={() => setAuditExpanded((v) => !v)}
          aria-expanded={auditExpanded}
          className="flex w-full items-center justify-between gap-3 p-5 text-left transition hover:bg-slate-50/70"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Admin Credit Audit Log
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {adminCredits.length}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              History of manual coin grants, deductions, and Premium adjustments made by admins.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
            <span>{auditExpanded ? "Collapse" : "Expand"}</span>
            {auditExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {auditExpanded && (
          <div className="border-t border-slate-100 px-5 pb-5 pt-3">
            {adminCredits.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                No manual credit adjustments yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                      <th className="py-2 pr-4">User</th>
                      <th className="py-2 pr-4">Adjustment</th>
                      <th className="py-2 pr-4">Reason</th>
                      <th className="py-2 pr-4">Ref</th>
                      <th className="py-2 pr-4">By Admin</th>
                      <th className="py-2 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adminCredits.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-800">
                          {c.userName ?? c.userEmail}
                        </td>
                        <td
                          className={`py-2.5 pr-4 font-semibold ${
                            c.amount > 0
                              ? "text-emerald-600"
                              : c.amount < 0
                                ? "text-red-600"
                                : "text-pink-600"
                          }`}
                        >
                          {c.amount > 0
                            ? `+${c.amount} coins`
                            : c.amount < 0
                              ? `${c.amount} coins`
                              : "Premium"}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {c.description}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                          {c.reference ?? "—"}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-500">
                          {c.adminEmail}
                        </td>
                        <td className="py-2.5 text-right text-xs text-slate-400">
                          {new Date(c.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
