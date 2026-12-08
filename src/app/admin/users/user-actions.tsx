"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

export default function UserActions({
  userId,
  isActive,
}: {
  userId: string
  isActive: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function act(action: "suspend" | "activate") {
    setBusy(true)
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    setBusy(false)
    if (res.ok) router.refresh()
    else alert("Action failed")
  }

  return isActive ? (
    <button
      type="button"
      onClick={() => act("suspend")}
      disabled={busy}
      className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
    >
      Suspend
    </button>
  ) : (
    <button
      type="button"
      onClick={() => act("activate")}
      disabled={busy}
      className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
    >
      Activate
    </button>
  )
}
