"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { usePathname, useRouter } from "next/navigation"
import type { Socket } from "socket.io-client"
import { getSocket } from "@/lib/socket"
import { CallProvider } from "@/components/call-manager"

type LikedOnlineToast = {
  userId: string
  displayName: string
  photo: string | null
  conversationId: string | null
}

type SocketContextValue = {
  socket: Socket | null
  connected: boolean
  unreadByConvo: Record<string, number>
  unreadTotal: number
  onlineUsers: Record<string, boolean>
  lastSeenByUser: Record<string, string>
  queryPresence: (userIds: string[]) => void
  setActiveConversation: (id: string | null) => void
  markConversationRead: (conversationId: string) => void
  refreshUnread: () => Promise<void>
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  connected: false,
  unreadByConvo: {},
  unreadTotal: 0,
  onlineUsers: {},
  lastSeenByUser: {},
  queryPresence: () => {},
  setActiveConversation: () => {},
  markConversationRead: () => {},
  refreshUnread: async () => {},
})

const PUBLIC_PATHS = new Set(["/", "/login", "/signup"])

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [socket, setSocket] = useState<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [unreadByConvo, setUnreadByConvo] = useState<Record<string, number>>({})
  const [onlineUsers, setOnlineUsers] = useState<Record<string, boolean>>({})
  const [lastSeenByUser, setLastSeenByUser] = useState<Record<string, string>>(
    {}
  )
  const [likedOnlineToast, setLikedOnlineToast] = useState<LikedOnlineToast | null>(
    null
  )
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeConvoRef = useRef<string | null>(null)
  const socketRef = useRef<Socket | null>(null)

  const refreshUnread = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations/unread")
      if (!res.ok) return
      const data = await res.json()
      setUnreadByConvo(data.byConversation ?? {})
    } catch {
      // ignore network glitches during nav
    }
  }, [])

  const setActiveConversation = useCallback((id: string | null) => {
    activeConvoRef.current = id
  }, [])

  const markConversationRead = useCallback((conversationId: string) => {
    setUnreadByConvo((prev) => {
      if (!prev[conversationId]) return prev
      const next = { ...prev }
      delete next[conversationId]
      return next
    })
    socketRef.current?.emit("messages:read", { conversationId })
  }, [])

  const queryPresence = useCallback((userIds: string[]) => {
    const unique = [...new Set(userIds.filter(Boolean))]
    if (unique.length === 0) return
    const runQuery = (s: Socket) => {
      s.emit(
        "presence:query",
        { userIds: unique },
        (ack: { ok?: boolean; onlineMap?: Record<string, boolean> }) => {
          if (ack?.ok && ack.onlineMap) {
            setOnlineUsers((prev) => ({ ...prev, ...ack.onlineMap }))
          }
        }
      )
    }

    if (socketRef.current) {
      runQuery(socketRef.current)
    } else {
      getSocket()
        .then((s) => runQuery(s))
        .catch(() => {})
    }
  }, [])

  useEffect(() => {
    if (PUBLIC_PATHS.has(pathname)) return

    let cancelled = false

    async function init() {
      const res = await fetch("/api/conversations/unread")
      if (!res.ok || cancelled) return
      const data = await res.json()
      if (!cancelled) {
        setUnreadByConvo(data.byConversation ?? {})
      }

      try {
        const s = await getSocket()
        if (cancelled) return
        socketRef.current = s
        setSocket(s)
        setConnected(s.connected)

        const onConnect = () => setConnected(true)
        const onDisconnect = () => setConnected(false)
        const onNotif = ({
          conversationId,
        }: {
          conversationId: string
        }) => {
          if (activeConvoRef.current === conversationId) {
            s.emit("messages:read", { conversationId })
            return
          }
          setUnreadByConvo((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] ?? 0) + 1,
          }))
        }

        const onPresence = ({
          userId,
          online,
          lastSeenAt,
        }: {
          userId: string
          online: boolean
          lastSeenAt: string | null
        }) => {
          setOnlineUsers((prev) => ({ ...prev, [userId]: online }))
          if (!online && lastSeenAt) {
            setLastSeenByUser((prev) => ({ ...prev, [userId]: lastSeenAt }))
          }
        }

        const onLikedOnline = (payload: LikedOnlineToast) => {
          setLikedOnlineToast(payload)
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
          toastTimerRef.current = setTimeout(() => {
            setLikedOnlineToast(null)
          }, 7000)

          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted" &&
            document.hidden
          ) {
            try {
              const n = new Notification(`${payload.displayName} is online now!`, {
                body: "Someone you liked just came online on SparkLovo.",
              })
              n.onclick = () => {
                window.focus()
                router.push(
                  payload.conversationId
                    ? `/chat/${payload.conversationId}`
                    : "/discover"
                )
              }
            } catch {
              // ignore browser notification errors
            }
          }
        }

        s.on("connect", onConnect)
        s.on("disconnect", onDisconnect)
        s.on("notification:message", onNotif)
        s.on("presence:update", onPresence)
        s.on("notification:liked-online", onLikedOnline)

        return () => {
          s.off("connect", onConnect)
          s.off("disconnect", onDisconnect)
          s.off("notification:message", onNotif)
          s.off("presence:update", onPresence)
          s.off("notification:liked-online", onLikedOnline)
        }
      } catch {
        // Not signed in or socket server offline
      }
    }

    let cleanup: (() => void) | undefined
    init().then((fn) => {
      cleanup = fn
    })

    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [pathname])

  const unreadTotal = useMemo(
    () => Object.values(unreadByConvo).reduce((sum, n) => sum + n, 0),
    [unreadByConvo]
  )

  const value = useMemo(
    () => ({
      socket,
      connected,
      unreadByConvo,
      unreadTotal,
      onlineUsers,
      lastSeenByUser,
      queryPresence,
      setActiveConversation,
      markConversationRead,
      refreshUnread,
    }),
    [
      socket,
      connected,
      unreadByConvo,
      unreadTotal,
      onlineUsers,
      lastSeenByUser,
      queryPresence,
      setActiveConversation,
      markConversationRead,
      refreshUnread,
    ]
  )

  return (
    <SocketContext.Provider value={value}>
      <CallProvider socket={socket}>
        {children}
        {likedOnlineToast && (
          <div className="fixed right-4 top-16 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-xl dark:border-emerald-500/40 dark:bg-[#1b1e23]">
            <div className="flex items-center gap-3">
              <div className="relative h-11 w-11 shrink-0">
                {likedOnlineToast.photo ? (
                  <img
                    src={likedOnlineToast.photo}
                    alt={likedOnlineToast.displayName}
                    className="h-11 w-11 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-sm font-bold text-white">
                    {likedOnlineToast.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">
                  {likedOnlineToast.displayName} is online now!
                </p>
                <p className="text-xs text-slate-500">
                  Someone you liked just came online.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLikedOnlineToast(null)}
                className="text-xs font-semibold text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="mt-2.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const dest = likedOnlineToast.conversationId
                    ? `/chat/${likedOnlineToast.conversationId}`
                    : "/discover"
                  setLikedOnlineToast(null)
                  router.push(dest)
                }}
                className="rounded-full bg-emerald-500 px-3.5 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                {likedOnlineToast.conversationId ? "Open Chat" : "View in Discover"}
              </button>
            </div>
          </div>
        )}
      </CallProvider>
    </SocketContext.Provider>
  )
}

export function useSocket() {
  return useContext(SocketContext)
}
