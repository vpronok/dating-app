"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check, X } from "lucide-react"

export default function VerificationActions({
  requestId,
}: {
  requestId: string
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function act(action: "approve" | "reject") {
    setBusy(true)
    const res = await fetch(`/api/admin/verifications/${requestId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    setBusy(false)
    if (res.ok) router.refresh()
    else alert("Action failed")
  }

  return (
    <div className="mt-4 flex gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => act("approve")}
        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
      >
        <Check className="h-3.5 w-3.5" />
        <span>Approve &amp; Verify</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => act("reject")}
        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
      >
        <X className="h-3.5 w-3.5" />
        <span>Reject</span>
      </button>
    </div>
  )
}
