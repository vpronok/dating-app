"use client"

import { Fragment, useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowDown,
  Check,
  CheckCheck,
  Coins,
  Crown,
  ImagePlus,
  Lock,
  Phone,
  PhoneMissed,
  Send,
  Smile,
  Video,
  X,
} from "lucide-react"
import { getSocket } from "@/lib/socket"
import { useSocket } from "@/components/socket-provider"
import { containsContactInfo } from "@/lib/contact-filter"
import { formatCallSummary } from "@/lib/call-log"

type ChatWallet = {
  coinBalance: number
  freeMessagesRemaining: number
  freeMessageLimit: number
  messageCoinCost: number
  isPremium: boolean
}

type Message = {
  id: string
  conversationId: string
  senderId: string
  content: string
  mediaUrl: string | null
  type: "TEXT" | "IMAGE" | "CALL"
  status?: "SENT" | "DELIVERED" | "READ"
  createdAt: string
  pending?: boolean
  hasRedactedContact?: boolean
}

const EMOJIS = [
  "😀","😂","😍","🥰","😎","😘","👍","🔥","❤️","😅",
  "🙈","😉","😭","🎉","✨","💯","🤔","😴","🙏","👀",
]

function formatTime(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

function formatDayLabel(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return "Today"
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday"
  return d.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  })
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

export default function ChatRoom({
  conversationId,
  meId,
  otherName,
  otherPhoto,
  initialWallet,
}: {
  conversationId: string
  meId: string
  otherName: string
  otherPhoto: string | null
  initialWallet: ChatWallet
}) {
  const { setActiveConversation, markConversationRead } = useSocket()

  const [wallet, setWallet] = useState<ChatWallet>(initialWallet)
  const [contactNotice, setContactNotice] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [text, setText] = useState("")
  const [status, setStatus] = useState("connecting…")
  const [otherTyping, setOtherTyping] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showEmoji, setShowEmoji] = useState(false)
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const initialScrolledRef = useRef(false)
  const isNearBottomRef = useRef(true)
  const typingActiveRef = useRef(false)
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior })
  }, [])

  const stopTypingNow = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = null
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false
      getSocket()
        .then((s) => s.emit("typing:stop", { conversationId }))
        .catch(() => {})
    }
  }, [conversationId])

  useEffect(() => {
    let active = true
    initialScrolledRef.current = false
    setLoadingHistory(true)
    setOtherTyping(false)
    setActiveConversation(conversationId)

    const onNew = (msg: Message) => {
      if (msg.conversationId !== conversationId) return
      if (msg.senderId !== meId) {
        setOtherTyping(false)
        markConversationRead(conversationId)
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        if (msg.senderId === meId) {
          const pendingIdx = prev.findIndex(
            (m) =>
              m.pending &&
              m.type === msg.type &&
              m.content === msg.content &&
              m.mediaUrl === msg.mediaUrl
          )
          if (pendingIdx !== -1) {
            const copy = [...prev]
            copy[pendingIdx] = msg
            return copy
          }
        }
        return [...prev, msg]
      })
    }

    const onTyping = (payload: {
      conversationId: string
      userId: string
      isTyping: boolean
    }) => {
      if (payload.conversationId === conversationId && payload.userId !== meId) {
        setOtherTyping(payload.isTyping)
      }
    }

    const onRead = (payload: {
      conversationId: string
      readerId: string
    }) => {
      if (payload.conversationId === conversationId && payload.readerId !== meId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.senderId === meId ? { ...m, status: "READ" } : m
          )
        )
      }
    }

    async function setup() {
      const res = await fetch(`/api/conversations/${conversationId}/messages`)
      if (res.ok && active) {
        const data = await res.json()
        setMessages(data.messages ?? [])
      }
      if (active) setLoadingHistory(false)

      const socket = await getSocket()
      if (!active) return

      socket.on("message:new", onNew)
      socket.on("typing:update", onTyping)
      socket.on("messages:read", onRead)

      socket.emit(
        "conversation:join",
        { conversationId },
        (ack: { ok?: boolean; error?: string }) => {
          if (!active) return
          setStatus(ack?.ok ? "connected" : ack?.error ?? "join failed")
          if (ack?.ok) {
            markConversationRead(conversationId)
          }
        }
      )
    }

    setup()

    return () => {
      active = false
      setActiveConversation(null)
      stopTypingNow()
      getSocket()
        .then((s) => {
          s.off("message:new", onNew)
          s.off("typing:update", onTyping)
          s.off("messages:read", onRead)
          s.emit("conversation:leave", { conversationId })
        })
        .catch(() => {})
    }
  }, [conversationId, meId, setActiveConversation, markConversationRead, stopTypingNow])

  useEffect(() => {
    if (loadingHistory) return
    if (!initialScrolledRef.current) {
      initialScrolledRef.current = true
      scrollToBottom("instant")
      return
    }
    if (isNearBottomRef.current) {
      scrollToBottom("smooth")
    }
  }, [messages, otherTyping, loadingHistory, scrollToBottom])

  function handleScroll() {
    const el = scrollContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    const near = distanceFromBottom < 140
    isNearBottomRef.current = near
    setShowScrollBtn(!near)
  }

  function resizeTextarea() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`
  }

  function notifyTyping(nextValue: string) {
    if (!nextValue.trim()) {
      stopTypingNow()
      return
    }
    if (!typingActiveRef.current) {
      typingActiveRef.current = true
      getSocket()
        .then((s) => s.emit("typing:start", { conversationId }))
        .catch(() => {})
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      typingActiveRef.current = false
      getSocket()
        .then((s) => s.emit("typing:stop", { conversationId }))
        .catch(() => {})
    }, 2000)
  }

  async function emitText(content: string) {
    const trimmed = content.trim()
    if (!trimmed) return
    stopTypingNow()
    setContactNotice(null)

    const hasPaidAccess = wallet.isPremium || wallet.coinBalance > 0
    if (!hasPaidAccess && containsContactInfo(trimmed)) {
      setContactNotice(
        "Sharing phone numbers or social handles is locked on the free plan. Buy coins or upgrade to Premium to share contact details."
      )
      return
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const optimistic: Message = {
      id: tempId,
      conversationId,
      senderId: meId,
      content: trimmed,
      mediaUrl: null,
      type: "TEXT",
      status: "SENT",
      createdAt: new Date().toISOString(),
      pending: true,
    }
    isNearBottomRef.current = true
    setMessages((prev) => [...prev, optimistic])

    const socket = await getSocket()
    socket.emit(
      "message:send",
      { conversationId, type: "TEXT", content: trimmed },
      (ack: {
        ok?: boolean
        error?: string
        code?: string
        message?: Message
        wallet?: {
          coinBalance: number
          freeMessagesRemaining: number
          isPremium: boolean
        }
      }) => {
        if (ack?.wallet) {
          setWallet((prev) => ({
            ...prev,
            coinBalance: ack.wallet!.coinBalance,
            freeMessagesRemaining: ack.wallet!.freeMessagesRemaining,
            isPremium: ack.wallet!.isPremium,
          }))
        }
        if (ack?.error) {
          if (ack.code === "CONTACT_RESTRICTED") {
            setContactNotice(ack.error)
            setStatus("connected")
          } else {
            setStatus(ack.code === "INSUFFICIENT_CREDITS" ? "connected" : ack.error)
          }
          setMessages((prev) => prev.filter((m) => m.id !== tempId))
        } else if (ack?.message) {
          setMessages((prev) => {
            const withoutTemp = prev.filter((m) => m.id !== tempId)
            if (withoutTemp.some((m) => m.id === ack.message!.id)) {
              return withoutTemp
            }
            return [...withoutTemp, ack.message!]
          })
        }
      }
    )
  }

  async function sendText(e?: React.FormEvent) {
    e?.preventDefault()
    const content = text.trim()
    if (!content) return
    setText("")
    setShowEmoji(false)
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto"
    }
    await emitText(content)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendText()
    }
  }

  async function sendImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setStatus("uploading image…")

    const fd = new FormData()
    fd.append("file", file)
    const res = await fetch("/api/chat/upload", { method: "POST", body: fd })
    const data = await res.json()

    if (e.target) e.target.value = ""

    if (!res.ok) {
      setUploading(false)
      setStatus(data.error ?? "upload failed")
      return
    }

    isNearBottomRef.current = true
    const socket = await getSocket()
    socket.emit(
      "message:send",
      { conversationId, type: "IMAGE", mediaUrl: data.url, content: "" },
      (ack: {
        ok?: boolean
        error?: string
        code?: string
        wallet?: {
          coinBalance: number
          freeMessagesRemaining: number
          isPremium: boolean
        }
      }) => {
        setUploading(false)
        if (ack?.wallet) {
          setWallet((prev) => ({
            ...prev,
            coinBalance: ack.wallet!.coinBalance,
            freeMessagesRemaining: ack.wallet!.freeMessagesRemaining,
            isPremium: ack.wallet!.isPremium,
          }))
        }
        setStatus(
          ack?.code === "INSUFFICIENT_CREDITS"
            ? "connected"
            : ack?.error ?? "connected"
        )
      }
    )
  }

  function addEmoji(emoji: string) {
    setText((t) => {
      const next = t + emoji
      notifyTyping(next)
      return next
    })
    textareaRef.current?.focus()
  }

  const showStatusBanner = status !== "connected"
  const canSend =
    wallet.isPremium ||
    wallet.freeMessagesRemaining > 0 ||
    wallet.messageCoinCost <= 0 ||
    wallet.coinBalance >= wallet.messageCoinCost
  const icebreakers = [
    `Hey ${otherName}!`,
    "How's your week going?",
    "Love your profile!",
  ]

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* Slim Monetization Status Strip */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-4 py-1.5 text-xs">
        {wallet.isPremium ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-pink-600">
            <Crown className="h-3.5 w-3.5" />
            <span>Premium · Unlimited messaging</span>
          </span>
        ) : wallet.freeMessagesRemaining > 0 ? (
          <span className="text-slate-600">
            <strong className="font-semibold text-slate-900">
              {wallet.freeMessagesRemaining}
            </strong>{" "}
            of {wallet.freeMessageLimit} free messages left
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <Coins className="h-3.5 w-3.5 text-amber-500" />
            <span>
              <strong className="font-semibold text-slate-900">
                {wallet.coinBalance}
              </strong>{" "}
              coins · {wallet.messageCoinCost} coin/msg
            </span>
          </span>
        )}
        <Link
          href="/wallet"
          className="font-semibold text-pink-600 hover:text-pink-700"
        >
          {wallet.isPremium ? "Wallet" : "Top up / Upgrade"}
        </Link>
      </div>

      {showStatusBanner && (
        <div
          className={`shrink-0 px-4 py-1.5 text-center text-xs font-medium ${
            status.includes("connecting") || status.includes("uploading")
              ? "bg-amber-50 text-amber-700"
              : "bg-red-50 text-red-700"
          }`}
        >
          {status}
        </div>
      )}

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto scroll-smooth bg-slate-50/70 px-3 py-4 sm:px-6"
      >
        {loadingHistory ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Loading conversation…
          </div>
        ) : messages.length === 0 && !otherTyping ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            {otherPhoto ? (
              <img
                src={otherPhoto}
                alt={otherName}
                className="mb-4 h-24 w-24 rounded-full object-cover shadow-md ring-4 ring-pink-100"
              />
            ) : (
              <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-3xl font-semibold text-white shadow-md ring-4 ring-pink-100">
                {getInitials(otherName)}
              </div>
            )}
            <p className="text-lg font-bold text-slate-900">
              You matched with {otherName}!
            </p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Break the ice with a quick hello or write your own message below.
            </p>
            {canSend && (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {icebreakers.map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => emitText(line)}
                    className="rounded-full border border-pink-200 bg-white px-4 py-2 text-sm font-medium text-pink-600 shadow-xs transition hover:border-pink-400 hover:bg-pink-50"
                  >
                    {line}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-1">
            {messages.map((m, idx) => {
              const isMe = m.senderId === meId
              const prev = messages[idx - 1]
              const next = messages[idx + 1]

              const dayKey = new Date(m.createdAt).toDateString()
              const prevDayKey = prev
                ? new Date(prev.createdAt).toDateString()
                : null
              const showDayDivider = dayKey !== prevDayKey

              const isFirstInGroup =
                showDayDivider || !prev || prev.senderId !== m.senderId
              const isLastInGroup =
                !next ||
                next.senderId !== m.senderId ||
                new Date(next.createdAt).toDateString() !== dayKey

              return (
                <Fragment key={m.id}>
                  {showDayDivider && (
                    <div className="flex justify-center py-3">
                      <span className="rounded-full bg-slate-200/75 px-3 py-1 text-[11px] font-medium text-slate-600">
                        {formatDayLabel(m.createdAt)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`flex items-end gap-2 ${
                      isMe ? "justify-end" : "justify-start"
                    } ${isFirstInGroup && !showDayDivider ? "pt-2.5" : ""}`}
                  >
                    {!isMe && (
                      <div className="w-8 shrink-0">
                        {isLastInGroup &&
                          (otherPhoto ? (
                            <img
                              src={otherPhoto}
                              alt={otherName}
                              className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
                            />
                          ) : (
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-xs font-semibold text-white">
                              {getInitials(otherName)}
                            </div>
                          ))}
                      </div>
                    )}

                    <div
                      className={`flex max-w-[78%] flex-col sm:max-w-[70%] ${
                        isMe ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`text-sm leading-relaxed shadow-xs transition-opacity ${
                          m.pending ? "opacity-70" : "opacity-100"
                        } ${
                          isMe
                            ? "rounded-2xl rounded-br-sm bg-gradient-to-br from-pink-500 to-rose-500 text-white"
                            : "rounded-2xl rounded-bl-sm border border-slate-200/80 bg-white text-slate-900"
                        } ${m.type === "IMAGE" ? "overflow-hidden p-1" : "px-4 py-2.5"}`}
                      >
                        {m.type === "CALL" ? (
                          (() => {
                            const info = formatCallSummary(m.content, isMe)
                            return (
                              <div className="flex items-center gap-3 py-0.5">
                                <div
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                                    isMe
                                      ? "bg-white/20 text-white"
                                      : info.isMissed
                                        ? "bg-rose-100 text-rose-600"
                                        : "bg-emerald-100 text-emerald-600"
                                  }`}
                                >
                                  {info.isMissed ? (
                                    <PhoneMissed className="h-4 w-4" />
                                  ) : info.mode === "VIDEO" ? (
                                    <Video className="h-4 w-4" />
                                  ) : (
                                    <Phone className="h-4 w-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold leading-tight">
                                    {info.title}
                                  </div>
                                  <div
                                    className={`mt-0.5 text-xs ${
                                      isMe
                                        ? "text-white/80"
                                        : info.isMissed
                                          ? "text-rose-500"
                                          : "text-slate-500"
                                    }`}
                                  >
                                    {info.subtitle
                                      ? `${info.subtitle} · ${formatTime(m.createdAt)}`
                                      : formatTime(m.createdAt)}
                                  </div>
                                </div>
                              </div>
                            )
                          })()
                        ) : m.type === "IMAGE" && m.mediaUrl ? (
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(m.mediaUrl)}
                            className="block cursor-zoom-in overflow-hidden rounded-xl focus:outline-none"
                          >
                            <img
                              src={m.mediaUrl}
                              alt="Shared image"
                              className="max-h-72 max-w-full rounded-xl object-cover"
                            />
                          </button>
                        ) : (
                          <div className="space-y-1.5">
                            <span className="whitespace-pre-wrap break-words">
                              {m.content}
                            </span>
                            {!isMe && m.hasRedactedContact && (
                              <Link
                                href="/wallet"
                                className="mt-1 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 transition hover:bg-amber-100"
                              >
                                <Lock className="h-3 w-3 shrink-0" />
                                <span>
                                  Contact details hidden — Buy coins or upgrade to Premium to view
                                </span>
                              </Link>
                            )}
                          </div>
                        )}
                      </div>

                      {isLastInGroup && (
                        <span className="mt-1 flex items-center gap-1 px-1 text-[11px] text-slate-400">
                          <span>
                            {m.pending ? "Sending…" : formatTime(m.createdAt)}
                          </span>
                          {isMe && !m.pending && (
                            <span
                              className={
                                m.status === "READ"
                                  ? "text-sky-500"
                                  : "text-slate-400"
                              }
                              title={m.status === "READ" ? "Read" : "Sent"}
                            >
                              {m.status === "READ" ? (
                                <CheckCheck className="h-3.5 w-3.5" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </Fragment>
              )
            })}

            {otherTyping && (
              <div className="flex items-end gap-2 pt-2">
                <div className="w-8 shrink-0">
                  {otherPhoto ? (
                    <img
                      src={otherPhoto}
                      alt={otherName}
                      className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-xs font-semibold text-white">
                      {getInitials(otherName)}
                    </div>
                  )}
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {showScrollBtn && (
        <button
          type="button"
          onClick={() => {
            isNearBottomRef.current = true
            setShowScrollBtn(false)
            scrollToBottom("smooth")
          }}
          className="absolute bottom-20 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur-xs transition hover:bg-slate-50"
        >
          <ArrowDown className="h-3.5 w-3.5" />
          <span>Latest messages</span>
        </button>
      )}

      {/* Composer or Read-Only Upgrade Prompt */}
      {!canSend ? (
        <div className="shrink-0 border-t border-pink-200/80 bg-gradient-to-r from-pink-50 to-rose-50 px-4 py-4">
          <div className="mx-auto flex max-w-3xl flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pink-100 text-pink-600">
                <Lock className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Free message limit reached ({wallet.freeMessageLimit}/{wallet.freeMessageLimit})
                </div>
                <p className="text-xs text-slate-600">
                  You can still read messages from {otherName}. Buy coins (from $1.50) or upgrade to Premium to reply.
                </p>
              </div>
            </div>
            <Link
              href="/wallet"
              className="shrink-0 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600"
            >
              Buy Coins / Upgrade
            </Link>
          </div>
        </div>
      ) : (
        <div className="relative shrink-0 border-t border-slate-200/80 bg-white px-3 py-2.5 sm:px-5 sm:py-3">
          {contactNotice && (
            <div className="mx-auto mb-2.5 flex max-w-3xl items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>{contactNotice}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href="/wallet"
                  className="rounded-full bg-pink-500 px-3 py-1 text-[11px] font-semibold text-white hover:bg-pink-600"
                >
                  Unlock
                </Link>
                <button
                  type="button"
                  onClick={() => setContactNotice(null)}
                  aria-label="Dismiss notice"
                  className="text-amber-700 hover:text-amber-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {showEmoji && (
            <div className="mx-auto mb-2.5 grid max-w-3xl grid-cols-10 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => addEmoji(emoji)}
                  className="flex h-9 w-full items-center justify-center rounded-lg text-xl transition hover:scale-110 hover:bg-slate-100"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={sendText}
            className="mx-auto flex max-w-3xl items-end gap-2"
          >
            <button
              type="button"
              onClick={() => setShowEmoji((s) => !s)}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                showEmoji
                  ? "bg-pink-100 text-pink-600"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
              title="Emoji"
              aria-label="Toggle emoji picker"
            >
              <Smile className="h-5 w-5" />
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
              title="Send photo"
              aria-label="Send photo"
            >
              <ImagePlus className="h-5 w-5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              onChange={sendImage}
              className="hidden"
            />

            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                resizeTextarea()
                notifyTyping(e.target.value)
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Message ${otherName}…`}
              className="max-h-32 min-h-[42px] min-w-0 flex-1 resize-none rounded-2xl bg-slate-100 px-4 py-2.5 text-sm leading-snug text-slate-900 placeholder-slate-500 outline-none transition focus:bg-white focus:ring-2 focus:ring-pink-400"
            />

            <button
              type="submit"
              disabled={!text.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-4 text-sm font-semibold text-white shadow-xs transition hover:from-pink-600 hover:to-rose-600 disabled:cursor-not-allowed disabled:opacity-40 sm:px-5"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      )}

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <img
            src={lightboxUrl}
            alt="Full size chat image"
            className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  )
}
