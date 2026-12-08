"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

export default function PhotoActions({
  photoId,
  currentStatus,
}: {
  photoId: string
  currentStatus?: string
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function act(action: "approve" | "reject") {
    setBusy(true)
    const res = await fetch(`/api/admin/photos/${photoId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    setBusy(false)
    if (res.ok) router.refresh()
    else alert("Action failed")
  }

  return (
    <div className="mt-3 flex gap-2">
      <button
        type="button"
        onClick={() => act("approve")}
        disabled={busy || currentStatus === "APPROVED"}
        className="flex-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {currentStatus === "APPROVED" ? "Approved" : "Approve"}
      </button>
      <button
        type="button"
        onClick={() => act("reject")}
        disabled={busy || currentStatus === "REJECTED"}
        className="flex-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {currentStatus === "REJECTED" ? "Rejected" : "Reject"}
      </button>
    </div>
  )
}
