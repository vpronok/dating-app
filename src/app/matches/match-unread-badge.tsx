"use client"

import { useSocket } from "@/components/socket-provider"

export default function MatchUnreadBadge({
  conversationId,
  initialCount,
}: {
  conversationId: string
  initialCount: number
}) {
  const { unreadByConvo } = useSocket()
  const count = unreadByConvo[conversationId] ?? initialCount
  if (count <= 0) return null

  return (
    <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-pink-500 px-1.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
      {count > 99 ? "99+" : count}
    </span>
  )
}
