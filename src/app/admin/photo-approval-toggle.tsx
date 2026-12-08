"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import type { PhotoApprovalMode } from "@/lib/app-settings"

export default function PhotoApprovalToggle({
  initialMode,
  pendingCount,
}: {
  initialMode: PhotoApprovalMode
  pendingCount: number
}) {
  const router = useRouter()
  const [mode, setMode] = useState<PhotoApprovalMode>(initialMode)
  const [busy, setBusy] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  async function selectMode(nextMode: PhotoApprovalMode) {
    if (nextMode === mode || busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoApprovalMode: nextMode }),
      })
      if (res.ok) {
        setMode(nextMode)
        setFeedback(
          nextMode === "AUTO_APPROVE"
            ? "Switched to Automatic Approval — new uploads will be approved immediately."
            : "Switched to Manual Review — new uploads will wait in Pending until approved."
        )
        router.refresh()
      } else {
        setFeedback("Could not update photo approval setting.")
      }
    } finally {
      setBusy(false)
    }
  }

  async function approveAllPending() {
    if (!confirm(`Approve all ${pendingCount} pending photo(s)?`)) return
    setBulkBusy(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/admin/photos/approve-all", { method: "POST" })
      const data = await res.json()
      if (res.ok) {
        setFeedback(`Approved ${data.count} pending photo(s).`)
        router.refresh()
      } else {
        setFeedback("Could not approve pending photos.")
      }
    } finally {
      setBulkBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            New Photo Upload Policy
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Choose what happens automatically when a user uploads a new profile picture.
          </p>
        </div>

        {pendingCount > 0 && (
          <button
            type="button"
            disabled={bulkBusy}
            onClick={approveAllPending}
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            {bulkBusy
              ? "Approving…"
              : `Approve all pending (${pendingCount})`}
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => selectMode("AUTO_APPROVE")}
          className={`flex flex-col items-start rounded-xl border p-4 text-left transition disabled:opacity-60 ${
            mode === "AUTO_APPROVE"
              ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500"
              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Automatic approval
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                mode === "AUTO_APPROVE"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {mode === "AUTO_APPROVE" ? "Active" : "Select"}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Photos are approved immediately on upload (standard dating app behavior).
            Admins can still review and reject photos anytime.
          </p>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => selectMode("MANUAL_REVIEW")}
          className={`flex flex-col items-start rounded-xl border p-4 text-left transition disabled:opacity-60 ${
            mode === "MANUAL_REVIEW"
              ? "border-amber-500 bg-amber-50/70 ring-1 ring-amber-500"
              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Require manual review first
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                mode === "MANUAL_REVIEW"
                  ? "bg-amber-600 text-white"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {mode === "MANUAL_REVIEW" ? "Active" : "Select"}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            New uploads start as Pending and appear in the review queue so an admin
            can approve or reject them before final approval.
          </p>
        </button>
      </div>

      {feedback && (
        <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
          {feedback}
        </p>
      )}
    </section>
  )
}
