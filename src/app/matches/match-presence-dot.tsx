"use client"

import { useEffect } from "react"
import { useSocket } from "@/components/socket-provider"

export default function MatchPresenceDot({ userId }: { userId: string }) {
  const { connected, onlineUsers, queryPresence } = useSocket()

  useEffect(() => {
    queryPresence([userId])
  }, [userId, connected, queryPresence])

  const isOnline = Boolean(onlineUsers[userId])

  return (
    <span
      title={isOnline ? "Online" : "Offline"}
      className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full ring-2 ring-white ${
        isOnline ? "bg-emerald-500" : "bg-slate-300"
      }`}
    />
  )
}
