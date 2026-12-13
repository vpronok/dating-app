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
import { usePathname } from "next/navigation"
import type { Socket } from "socket.io-client"
import { getSocket } from "@/lib/socket"
import { CallProvider } from "@/components/call-manager"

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
  const [socket, setSocket] = useState<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [unreadByConvo, setUnreadByConvo] = useState<Record<string, number>>({})
  const [onlineUsers, setOnlineUsers] = useState<Record<string, boolean>>({})
  const [lastSeenByUser, setLastSeenByUser] = useState<Record<string, string>>(
    {}
  )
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

        s.on("connect", onConnect)
        s.on("disconnect", onDisconnect)
        s.on("notification:message", onNotif)
        s.on("presence:update", onPresence)

        return () => {
          s.off("connect", onConnect)
          s.off("disconnect", onDisconnect)
          s.off("notification:message", onNotif)
          s.off("presence:update", onPresence)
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
      <CallProvider socket={socket}>{children}</CallProvider>
    </SocketContext.Provider>
  )
}

export function useSocket() {
  return useContext(SocketContext)
}
