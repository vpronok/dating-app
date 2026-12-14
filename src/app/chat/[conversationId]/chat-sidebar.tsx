"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { BadgeCheck, Camera, Phone, Search } from "lucide-react"
import { useSocket } from "@/components/socket-provider"
import { formatCallPreview } from "@/lib/call-log"

export type SidebarConversation = {
  conversationId: string
  otherId: string
  otherName: string
  otherPhoto: string | null
  otherVerified?: boolean
  lastMessageText: string | null
  lastMessageType: "TEXT" | "IMAGE" | "CALL" | null
  lastActivityAt: string
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?"
  )
}

function formatShortTime(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return "Now"
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24 && d.toDateString() === now.toDateString()) return `${diffHr}h`
  return d.toLocaleDateString([], { month: "short", day: "numeric" })
}

export default function ChatSidebar({
  conversations: initialConversations,
  activeConversationId,
}: {
  conversations: SidebarConversation[]
  activeConversationId: string
}) {
  const { socket, connected, unreadByConvo, onlineUsers, queryPresence } =
    useSocket()
  const [conversations, setConversations] = useState(initialConversations)
  const [query, setQuery] = useState("")

  useEffect(() => {
    setConversations(initialConversations)
  }, [initialConversations])

  useEffect(() => {
    queryPresence(conversations.map((c) => c.otherId))
  }, [conversations, connected, queryPresence])

  // Live-update sidebar preview & order when new messages arrive
  useEffect(() => {
    if (!socket) return
    const onNotif = ({
      conversationId,
      message,
    }: {
      conversationId: string
      message: { content: string; type: "TEXT" | "IMAGE" | "CALL"; createdAt: string }
    }) => {
      setConversations((prev) =>
        prev
          .map((c) =>
            c.conversationId === conversationId
              ? {
                  ...c,
                  lastMessageText:
                    message.type === "CALL"
                      ? formatCallPreview(message.content)
                      : message.content,
                  lastMessageType: message.type,
                  lastActivityAt: message.createdAt,
                }
              : c
          )
          .sort(
            (a, b) =>
              new Date(b.lastActivityAt).getTime() -
              new Date(a.lastActivityAt).getTime()
          )
      )
    }

    const onMessageNew = (message: {
      conversationId?: string
      content: string
      type: "TEXT" | "IMAGE" | "CALL"
      createdAt: string
    }) => {
      if (!message.conversationId) return
      onNotif({ conversationId: message.conversationId, message })
    }

    socket.on("notification:message", onNotif)
    socket.on("message:new", onMessageNew)
    return () => {
      socket.off("notification:message", onNotif)
      socket.off("message:new", onMessageNew)
    }
  }, [socket])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter((c) => c.otherName.toLowerCase().includes(q))
  }, [conversations, query])

  return (
    <aside className="hidden md:flex md:w-76 lg:w-88 shrink-0 flex-col border-r border-slate-200/80 bg-white">
      <div className="border-b border-slate-200/80 px-4 py-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Messages</h2>
          <span className="rounded-full bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-600">
            {conversations.length}
          </span>
        </div>
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations…"
            className="w-full rounded-full bg-slate-100 py-1.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:bg-white focus:ring-2 focus:ring-pink-300"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-slate-400">
            No conversations found.
          </p>
        ) : (
          <ul className="space-y-1">
            {filtered.map((c) => {
              const active = c.conversationId === activeConversationId
              const unread = active ? 0 : unreadByConvo[c.conversationId] ?? 0
              const isImage = c.lastMessageType === "IMAGE"
              const isCall = c.lastMessageType === "CALL"
              const preview = isImage
                ? "Photo"
                : isCall
                  ? c.lastMessageText || "Call"
                  : c.lastMessageText || "New match — say hi!"

              return (
                <li key={c.conversationId}>
                  <Link
                    href={`/chat/${c.conversationId}`}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition ${
                      active
                        ? "bg-pink-50/90 ring-1 ring-pink-200/80"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="relative shrink-0">
                      {c.otherPhoto ? (
                        <img
                          src={c.otherPhoto}
                          alt={c.otherName}
                          className="h-11 w-11 rounded-full object-cover ring-2 ring-white shadow-xs"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-sm font-semibold text-white shadow-xs">
                          {getInitials(c.otherName)}
                        </div>
                      )}
                      <span
                        title={onlineUsers[c.otherId] ? "Online" : "Offline"}
                        className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-white ${
                          onlineUsers[c.otherId]
                            ? "bg-emerald-500"
                            : "bg-slate-300"
                        }`}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`flex items-center gap-1 truncate text-sm font-semibold ${
                            active ? "text-pink-700" : "text-slate-900"
                          }`}
                        >
                          <span className="truncate">{c.otherName}</span>
                          {c.otherVerified && (
                            <BadgeCheck
                              aria-label="Verified"
                              className="h-4 w-4 shrink-0 fill-sky-500 text-white"
                            />
                          )}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatShortTime(c.lastActivityAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={`flex items-center gap-1 truncate text-xs ${
                            unread > 0
                              ? "font-semibold text-slate-900"
                              : "text-slate-500"
                          }`}
                        >
                          {isImage && (
                            <Camera className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          {isCall && (
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate">{preview}</span>
                        </p>
                        {unread > 0 && (
                          <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-pink-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
