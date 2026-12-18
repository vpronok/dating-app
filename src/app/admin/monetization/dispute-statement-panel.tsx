"use client"

import { useEffect, useMemo, useState } from "react"
import {
  FileText,
  Mail,
  RefreshCw,
  Search,
  Send,
} from "lucide-react"

type UserOption = {
  id: string
  email: string
  displayName: string | null
  coinBalance: number
  freeMessagesUsed: number
  premiumUntil: string | null
}

type StatementResponse = {
  user: {
    id: string
    email: string
    displayName: string | null
    country: string | null
    coinBalance: number
    freeMessagesUsed: number
    isPremium: boolean
    premiumUntil: string | null
  }
  summary: {
    totalAdded: number
    totalSpent: number
    spendByType: {
      CALL_SPEND: number
      MESSAGE_SPEND: number
      SUPERLIKE_SPEND: number
      BOOST_SPEND: number
    }
  }
  transactions: Array<{
    id: string
    type: string
    description: string
    amount: number
    balanceAfter: number
    reference: string | null
    createdAt: string
  }>
  payments: Array<{
    id: string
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
  }>
}

const TX_LABELS: Record<string, string> = {
  PURCHASE: "Recharge",
  ADMIN_CREDIT: "Admin Credit",
  ADMIN_DEBIT: "Admin Debit",
  MESSAGE_SPEND: "Message Deduction",
  SUPERLIKE_SPEND: "Super Like Deduction",
  BOOST_SPEND: "Boost Deduction",
  CALL_SPEND: "Voice / Video Call Deduction",
}

export default function DisputeStatementPanel({
  users,
}: {
  users: UserOption[]
}) {
  const [search, setSearch] = useState("")
  const [userId, setUserId] = useState(users[0]?.id ?? "")
  const [statement, setStatement] = useState<StatementResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<"deductions" | "all_tx" | "payments">("deductions")
  const [adminNote, setAdminNote] = useState("")
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.displayName ?? "").toLowerCase().includes(q)
    )
  }, [users, search])

  async function loadStatement(targetId: string) {
    if (!targetId) return
    setLoading(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetId)}/statement`)
      const data = await res.json().catch(() => null)
      if (res.ok && data) {
        setStatement(data)
      } else {
        setFeedback({
          type: "error",
          text: data?.error ?? "Could not load user credit statement.",
        })
      }
    } catch {
      setFeedback({ type: "error", text: "Network error loading statement." })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (userId) {
      loadStatement(userId)
    }
  }, [userId])

  async function sendStatementEmail() {
    if (!userId || sending) return
    setSending(true)
    setFeedback(null)
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(userId)}/statement`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note: adminNote.trim() || undefined }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setFeedback({
          type: "success",
          text: `Statement emailed to ${data.sentTo} (${data.counts?.payments ?? 0} payments, ${data.counts?.transactions ?? 0} credit entries).`,
        })
        setAdminNote("")
      } else {
        setFeedback({
          type: "error",
          text: data.error ?? "Failed to send statement email.",
        })
      }
    } catch {
      setFeedback({ type: "error", text: "Network error sending statement email." })
    } finally {
      setSending(false)
    }
  }

  const visibleTx = useMemo(() => {
    if (!statement) return []
    if (tab === "deductions") {
      return statement.transactions.filter((t) => t.amount < 0)
    }
    return statement.transactions
  }, [statement, tab])

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-pink-500" />
            <h2 className="text-base font-semibold text-slate-900">
              Dispute Resolution · User Deductions &amp; Statement Email
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Users cannot view call/message deductions in their Credit tab. Inspect full recharge &amp; deduction history here and email an official statement upon request.
          </p>
        </div>

        <button
          type="button"
          onClick={() => userId && loadStatement(userId)}
          disabled={loading || !userId}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* User Picker + Search */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter users by name or email…"
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-pink-500"
          />
        </div>
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-pink-500"
        >
          {filteredUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {(u.displayName ? `${u.displayName} · ` : "") + u.email} ({u.coinBalance} coins)
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div
          className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-400">
          Loading user credit statement…
        </p>
      ) : statement ? (
        <div className="mt-4 space-y-4">
          {/* Deduction Summary Pills */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-[11px] font-medium text-slate-500">Current Balance</div>
              <div className="mt-0.5 text-base font-bold text-slate-900">
                {statement.user.coinBalance} coins
              </div>
              <div className="text-[10px] text-slate-500">
                Country: {statement.user.country ?? "Not set"}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-[11px] font-medium text-slate-500">Calls Deducted</div>
              <div className="mt-0.5 text-base font-bold text-rose-600">
                -{statement.summary.spendByType.CALL_SPEND}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-[11px] font-medium text-slate-500">Messages Deducted</div>
              <div className="mt-0.5 text-base font-bold text-rose-600">
                -{statement.summary.spendByType.MESSAGE_SPEND}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-[11px] font-medium text-slate-500">Super Likes</div>
              <div className="mt-0.5 text-base font-bold text-rose-600">
                -{statement.summary.spendByType.SUPERLIKE_SPEND}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-[11px] font-medium text-slate-500">Boosts</div>
              <div className="mt-0.5 text-base font-bold text-rose-600">
                -{statement.summary.spendByType.BOOST_SPEND}
              </div>
            </div>
          </div>

          {/* Email Statement Controls */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-pink-500" />
              <input
                type="text"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                maxLength={500}
                placeholder={`Optional support note to include in email to ${statement.user.email}…`}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-pink-500"
              />
            </div>
            <button
              type="button"
              disabled={sending}
              onClick={sendStatementEmail}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-pink-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-pink-700 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? "Sending…" : "Email Statement to User"}</span>
            </button>
          </div>

          {/* Ledger Filter Tabs */}
          <div className="flex items-center gap-2">
            {(
              [
                ["deductions", `Deductions (${statement.transactions.filter((t) => t.amount < 0).length})`],
                ["all_tx", `All Credit Activity (${statement.transactions.length})`],
                ["payments", `Recharges / Payments (${statement.payments.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === key
                    ? "bg-pink-500 text-white"
                    : "bg-slate-100 text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Table */}
          {tab === "payments" ? (
            statement.payments.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-400">
                No recharge payments for this user.
              </p>
            ) : (
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 pr-3">Gateway</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {statement.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 text-slate-500">
                          {new Date(p.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 pr-3 font-medium text-slate-800">
                          {p.kind === "PREMIUM_MONTHLY"
                            ? `Premium (${p.premiumDays}d)`
                            : `${p.coinsGranted} Coins`}
                        </td>
                        <td className="py-2 pr-3 text-slate-600">{p.provider}</td>
                        <td className="py-2 pr-3 text-slate-800">
                          ${p.amountUsd.toFixed(2)}
                          {p.amountKes ? ` (KSh ${p.amountKes.toLocaleString()})` : ""}
                        </td>
                        <td className="py-2 font-semibold">
                          <span
                            className={
                              p.status === "COMPLETED"
                                ? "text-emerald-600"
                                : p.status === "FAILED"
                                  ? "text-rose-600"
                                  : "text-amber-600"
                            }
                          >
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : visibleTx.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-400">
              No credit {tab === "deductions" ? "deductions" : "entries"} for this user.
            </p>
          ) : (
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 pr-3 text-right">Coins</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleTx.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2 pr-3 text-slate-500">
                        {new Date(t.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-slate-800">
                        {TX_LABELS[t.type] ?? t.type}
                      </td>
                      <td className="py-2 pr-3 text-slate-600">{t.description}</td>
                      <td
                        className={`py-2 pr-3 text-right font-bold ${
                          t.amount >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {t.amount >= 0 ? `+${t.amount}` : t.amount}
                      </td>
                      <td className="py-2 text-right text-slate-600">
                        {t.balanceAfter}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </section>
  )
}
