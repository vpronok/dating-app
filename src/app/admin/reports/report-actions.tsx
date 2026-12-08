"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

export default function ReportActions({ reportId }: { reportId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function act(action: "dismiss" | "review" | "ban") {
    if (action === "ban" && !confirm("Ban this user? They will be suspended.")) return
    setBusy(true)
    const res = await fetch(`/api/admin/reports/${reportId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    setBusy(false)
    if (res.ok) router.refresh()
    else alert("Action failed")
  }

  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      <button
        type="button"
        onClick={() => act("review")}
        disabled={busy}
        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
      >
        Mark reviewed
      </button>
      <button
        type="button"
        onClick={() => act("dismiss")}
        disabled={busy}
        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
      >
        Dismiss
      </button>
      <button
        type="button"
        onClick={() => act("ban")}
        disabled={busy}
        className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
      >
        Ban user
      </button>
    </div>
  )
}
