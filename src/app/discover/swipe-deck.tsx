"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Compass,
  MapPin,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Star,
  ThumbsUp,
  Users,
  Video,
  X,
  Zap,
} from "lucide-react"
import { useSocket } from "@/components/socket-provider"
import { useCall } from "@/components/call-manager"

type VideoCallUser = {
  userId: string
  displayName: string
  age: number
  city: string | null
  bio: string | null
  isVerified?: boolean
  isBoosted?: boolean
  photo: string | null
  distanceKm: number | null
  isMatched: boolean
  conversationId: string | null
  lastActiveAt: string
}

type Candidate = {
  userId: string
  displayName: string
  bio: string | null
  city: string | null
  age: number
  interests: string[]
  isVerified?: boolean
  isBoosted?: boolean
  mySwipeType?: "LIKE" | "SUPERLIKE" | "PASS" | null
  previouslyLiked?: boolean
  likedType?: "LIKE" | "SUPERLIKE" | null
  isMatched?: boolean
  conversationId?: string | null
  lastActiveAt?: string | null
  photos: string[]
  distanceKm: number | null
}

type DiscoverWallet = {
  coinBalance: number
  isBoosted: boolean
  boostedUntil: string | null
  superLikeCoinCost: number
  boostCoinCost: number
  boostDurationMinutes: number
}

type MatchModal = {
  displayName: string
  photo: string | null
  conversationId: string | null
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

function formatLastActive(iso?: string | null): string {
  if (!iso) return "Active recently"
  const diffMs = Date.now() - new Date(iso).getTime()
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Just now"
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return `${Math.floor(days / 30)}mo ago`
}

export default function SwipeDeck({
  initialWallet,
}: {
  initialWallet: DiscoverWallet
}) {
  const router = useRouter()
  const { onlineUsers, queryPresence } = useSocket()
  const { startCall, inCall } = useCall()
  const [view, setView] = useState<"feed" | "video">("feed")
  const [searchQuery, setSearchQuery] = useState("")
  const [videoUsers, setVideoUsers] = useState<VideoCallUser[]>([])
  const [videoLoading, setVideoLoading] = useState(false)
  const [callingUserId, setCallingUserId] = useState<string | null>(null)
  const [videoError, setVideoError] = useState<string | null>(null)

  const [viewProfileId, setViewProfileId] = useState<string | null>(null)
  const [viewPhotoIdx, setViewPhotoIdx] = useState(0)

  const [msgTarget, setMsgTarget] = useState<{
    userId: string
    displayName: string
  } | null>(null)
  const [msgDraft, setMsgDraft] = useState("")
  const [msgBusy, setMsgBusy] = useState(false)
  const [msgError, setMsgError] = useState("")

  const [wallet, setWallet] = useState<DiscoverWallet>(initialWallet)
  const [boostBusy, setBoostBusy] = useState(false)
  const [coinPrompt, setCoinPrompt] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState("")
  const [matchModal, setMatchModal] = useState<MatchModal | null>(null)

  const showToast = useCallback((text: string) => {
    setToastMsg(text)
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === text ? null : cur))
    }, 3200)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg("")
    try {
      const res = await fetch("/api/discover")
      const data = await res.json()
      if (res.ok) {
        const list: Candidate[] = data.candidates ?? []
        setCandidates(list)
        setTotalCount(
          typeof data.totalCount === "number" ? data.totalCount : list.length
        )
        if (list.length > 0) {
          queryPresence(list.map((c) => c.userId))
        }
      } else {
        setErrorMsg(data.error ?? "Could not load profiles")
      }
    } catch {
      setErrorMsg("Network error while loading profiles")
    } finally {
      setLoading(false)
    }
  }, [queryPresence])

  useEffect(() => {
    load()
  }, [load])

  const loadVideoUsers = useCallback(async () => {
    setVideoLoading(true)
    setVideoError(null)
    try {
      const res = await fetch("/api/discover/video-call")
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const list: VideoCallUser[] = data.users ?? []
        setVideoUsers(list)
        if (list.length > 0) {
          queryPresence(list.map((u) => u.userId))
        }
      } else {
        setVideoError(data.error ?? "Could not load users for video calling.")
      }
    } catch {
      setVideoError("Network error while loading video call list.")
    } finally {
      setVideoLoading(false)
    }
  }, [queryPresence])

  useEffect(() => {
    if (view === "video") {
      loadVideoUsers()
    }
  }, [view, loadVideoUsers])

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return candidates
    return candidates.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        (c.city && c.city.toLowerCase().includes(q))
    )
  }, [candidates, searchQuery])

  const viewingCandidate = useMemo(
    () => candidates.find((c) => c.userId === viewProfileId) ?? null,
    [candidates, viewProfileId]
  )

  async function startVideoCallWithUser(user: VideoCallUser) {
    if (callingUserId || inCall) return
    setCallingUserId(user.userId)
    setVideoError(null)
    try {
      let convoId = user.conversationId
      if (!convoId) {
        const res = await fetch("/api/discover/video-call", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetUserId: user.userId }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.conversationId) {
          setVideoError(data.error ?? "Could not start video call right now.")
          return
        }
        convoId = data.conversationId
        setVideoUsers((prev) =>
          prev.map((u) =>
            u.userId === user.userId
              ? { ...u, conversationId: convoId, isMatched: true }
              : u
          )
        )
      }

      await startCall({
        conversationId: convoId!,
        otherUserId: user.userId,
        otherName: user.displayName,
        otherPhoto: user.photo,
        mode: "VIDEO",
      })
    } catch {
      setVideoError("Network error while initiating video call.")
    } finally {
      setCallingUserId(null)
    }
  }

  async function sendDirectMessage(e: React.FormEvent) {
    e.preventDefault()
    if (!msgTarget || !msgDraft.trim() || msgBusy) return
    setMsgBusy(true)
    setMsgError("")
    try {
      const res = await fetch("/api/message-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: msgTarget.userId,
          content: msgDraft.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 402 || data.code === "INSUFFICIENT_CREDITS") {
          setMsgTarget(null)
          setCoinPrompt(
            data.error ?? "More coins needed to send a message request."
          )
        } else {
          setMsgError(data.error ?? "Could not send message request")
        }
        return
      }
      setMsgTarget(null)
      setMsgDraft("")
      if (data.conversationId) {
        router.push(`/chat/${data.conversationId}`)
      }
    } catch {
      setMsgError("Network error while sending message")
    } finally {
      setMsgBusy(false)
    }
  }

  async function handleLikeAction(
    target: Candidate,
    type: "LIKE" | "SUPERLIKE"
  ) {
    if (busyUserId) return
    if (
      type === "SUPERLIKE" &&
      wallet.superLikeCoinCost > 0 &&
      wallet.coinBalance < wallet.superLikeCoinCost
    ) {
      setCoinPrompt(
        `A Super Like costs ${wallet.superLikeCoinCost} coins. You currently have ${wallet.coinBalance} coins.`
      )
      return
    }

    setBusyUserId(target.userId)
    try {
      const res = await fetch("/api/swipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ swipeeId: target.userId, type }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 402) {
        setCoinPrompt(data.error ?? "Not enough coins for a Super Like.")
        return
      }
      if (!res.ok) {
        showToast(data.error ?? "Could not send like right now.")
        return
      }

      if (typeof data.coinBalance === "number") {
        setWallet((w) => ({ ...w, coinBalance: data.coinBalance }))
      }

      setCandidates((prev) =>
        prev.map((c) =>
          c.userId === target.userId
            ? {
                ...c,
                mySwipeType: type,
                previouslyLiked: true,
                likedType: type,
                isMatched: Boolean(data.match || c.isMatched),
                conversationId: data.conversationId ?? c.conversationId ?? null,
              }
            : c
        )
      )

      if (data.match) {
        setMatchModal({
          displayName: target.displayName,
          photo: target.photos[0] ?? null,
          conversationId: data.conversationId ?? null,
        })
      } else {
        showToast(
          type === "SUPERLIKE"
            ? `Sent a Super Like to ${target.displayName}!`
            : `Liked ${target.displayName}!`
        )
      }
    } catch {
      showToast("Network error while sending like.")
    } finally {
      setBusyUserId(null)
    }
  }

  async function triggerBoost() {
    if (wallet.isBoosted || boostBusy) return
    if (wallet.boostCoinCost > 0 && wallet.coinBalance < wallet.boostCoinCost) {
      setCoinPrompt(
        `Boosting your profile for ${wallet.boostDurationMinutes} min costs ${wallet.boostCoinCost} coins. You currently have ${wallet.coinBalance} coins.`
      )
      return
    }
    setBoostBusy(true)
    try {
      const res = await fetch("/api/boost", { method: "POST" })
      const data = await res.json()
      if (res.status === 402) {
        setCoinPrompt(data.error ?? "Not enough coins to boost your profile.")
      } else if (res.ok) {
        setWallet((w) => ({
          ...w,
          isBoosted: true,
          boostedUntil: data.boostedUntil,
          coinBalance:
            typeof data.coinBalance === "number"
              ? data.coinBalance
              : w.coinBalance,
        }))
        showToast("Your profile is boosted!")
      }
    } finally {
      setBoostBusy(false)
    }
  }

  const viewSwitcher = (
    <div className="mb-3.5 grid w-full max-w-md grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
      <button
        type="button"
        onClick={() => setView("feed")}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
          view === "feed"
            ? "bg-white text-pink-600 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        <Compass className="h-3.5 w-3.5" />
        <span>Find your Match</span>
      </button>
      <button
        type="button"
        onClick={() => setView("video")}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
          view === "video"
            ? "bg-white text-pink-600 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        <Video className="h-3.5 w-3.5" />
        <span>Video Call</span>
      </button>
    </div>
  )

  const profileDetailModal = viewingCandidate && (() => {
    const c = viewingCandidate
    const isOnline = Boolean(onlineUsers[c.userId])
    const isBusy = busyUserId === c.userId
    const swipeStatus = c.mySwipeType ?? c.likedType ?? null
    const hasInteracted = swipeStatus !== null
    const activePhoto = c.photos[viewPhotoIdx] ?? c.photos[0] ?? null

    return (
      <div
        onClick={() => setViewProfileId(null)}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
        >
          <div className="relative h-[380px] w-full bg-slate-900">
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={c.displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-400 via-rose-400 to-amber-300 text-6xl font-bold text-white">
                {getInitials(c.displayName)}
              </div>
            )}

            <button
              type="button"
              aria-label="Close profile"
              onClick={() => setViewProfileId(null)}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition hover:bg-black/75"
            >
              <X className="h-5 w-5" />
            </button>

            {c.photos.length > 1 && (
              <>
                <div className="absolute inset-x-3 top-3 mr-11 flex gap-1.5">
                  {c.photos.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1 flex-1 rounded-full ${
                        idx === viewPhotoIdx ? "bg-white" : "bg-white/40"
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() =>
                    setViewPhotoIdx((p) => (p > 0 ? p - 1 : c.photos.length - 1))
                  }
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() =>
                    setViewPhotoIdx((p) => (p + 1) % c.photos.length)
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pb-4 pt-14 text-white">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-2xl font-extrabold">
                  {c.displayName}, {c.age}
                </h2>
                {c.isVerified && (
                  <BadgeCheck className="h-5 w-5 shrink-0 text-sky-400" />
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-white/90">
                {(c.city || c.distanceKm != null) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {[
                      c.city,
                      c.distanceKm != null ? `${c.distanceKm} km away` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isOnline ? "bg-emerald-400" : "bg-slate-400"
                    }`}
                  />
                  {isOnline ? "Online" : formatLastActive(c.lastActiveAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-4 p-5">
            {c.bio && (
              <p className="text-sm leading-relaxed text-slate-600">{c.bio}</p>
            )}

            {c.interests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {c.interests.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleLikeAction(c, "LIKE")}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
              >
                <ThumbsUp className="h-4 w-4" />
                <span>
                  {isBusy
                    ? "Sending…"
                    : hasInteracted
                      ? "Like Again"
                      : "Like"}
                </span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleLikeAction(c, "SUPERLIKE")}
                title={`Super Like (${wallet.superLikeCoinCost} coins)`}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-xs font-bold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
              >
                <Star className="h-4 w-4" />
                <span>{wallet.superLikeCoinCost}</span>
              </button>

              {c.isMatched && c.conversationId ? (
                <Link
                  href={`/chat/${c.conversationId}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Chat</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setViewProfileId(null)
                    setMsgDraft("")
                    setMsgError("")
                    setMsgTarget({
                      userId: c.userId,
                      displayName: c.displayName,
                    })
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-3 text-xs font-bold text-violet-700 hover:bg-violet-100"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Message</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  })()

  const messageModal = msgTarget && (
    <div
      onClick={() => !msgBusy && setMsgTarget(null)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
    >
      <form
        onSubmit={sendDirectMessage}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center gap-2 text-slate-900">
          <MessageCircle className="h-5 w-5 text-violet-600" />
          <h3 className="text-lg font-bold">Message {msgTarget.displayName}</h3>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Send a direct message request without waiting for a mutual match.
        </p>
        <textarea
          rows={3}
          maxLength={1000}
          value={msgDraft}
          onChange={(e) => setMsgDraft(e.target.value)}
          placeholder="Say hello and introduce yourself…"
          className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
          required
        />
        {msgError && (
          <p className="mt-2 text-xs font-medium text-red-600">{msgError}</p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setMsgTarget(null)}
            disabled={msgBusy}
            className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={msgBusy || !msgDraft.trim()}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{msgBusy ? "Sending…" : "Send"}</span>
          </button>
        </div>
      </form>
    </div>
  )

  const coinModal = coinPrompt && (
    <div
      onClick={() => setCoinPrompt(null)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
          <Coins className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-bold text-slate-900">More credit needed</h3>
        <p className="mt-1.5 text-sm text-slate-600">{coinPrompt}</p>
        <div className="mt-5 flex flex-col gap-2">
          <Link
            href="/wallet"
            className="w-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-pink-600 hover:to-rose-600"
          >
            Buy Credit
          </Link>
          <button
            type="button"
            onClick={() => setCoinPrompt(null)}
            className="w-full rounded-full border border-slate-200 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  )

  const celebrationModal = matchModal && (
    <div
      onClick={() => setMatchModal(null)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-2xl"
      >
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-md">
          <Sparkles className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
          It&apos;s a Match!
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          You and <strong className="text-slate-900">{matchModal.displayName}</strong> liked each other.
        </p>

        {matchModal.photo && (
          <img
            src={matchModal.photo}
            alt={matchModal.displayName}
            className="mx-auto mt-4 h-24 w-24 rounded-full object-cover ring-4 ring-pink-100"
          />
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {matchModal.conversationId && (
            <Link
              href={`/chat/${matchModal.conversationId}`}
              className="w-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600"
            >
              Send a Message
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMatchModal(null)}
            className="w-full rounded-full border border-slate-200 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Keep browsing
          </button>
        </div>
      </div>
    </div>
  )

  if (view === "video") {
    const sortedVideoUsers = [...videoUsers].sort((a, b) => {
      const aOnline = Boolean(onlineUsers[a.userId])
      const bOnline = Boolean(onlineUsers[b.userId])
      if (aOnline !== bOnline) return aOnline ? -1 : 1
      return 0
    })

    return (
      <div className="flex w-full max-w-md flex-col items-center">
        {viewSwitcher}
        {videoError && (
          <div className="mb-3 w-full rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {videoError}
          </div>
        )}
        <div className="mb-3 flex w-full items-center justify-between px-1">
          <p className="text-xs font-semibold text-slate-500">
            Tap Video Call to start a live face-to-face call
          </p>
          <button
            type="button"
            onClick={loadVideoUsers}
            className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 hover:text-pink-700"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>

        {videoLoading ? (
          <div className="w-full rounded-3xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500">
            Loading people available to video call…
          </div>
        ) : sortedVideoUsers.length === 0 ? (
          <div className="w-full rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-pink-50 text-pink-500">
              <Video className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              No one available right now
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Check back shortly or browse Find your Match to meet more people.
            </p>
          </div>
        ) : (
          <div className="w-full space-y-3">
            {sortedVideoUsers.map((user) => {
              const isOnline = Boolean(onlineUsers[user.userId])
              const isCalling = callingUserId === user.userId
              return (
                <div
                  key={user.userId}
                  className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs"
                >
                  <div className="relative shrink-0">
                    {user.photo ? (
                      <img
                        src={user.photo}
                        alt={user.displayName}
                        className="h-15 w-15 rounded-full object-cover ring-2 ring-slate-100"
                      />
                    ) : (
                      <div className="flex h-15 w-15 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-base font-bold text-white">
                        {getInitials(user.displayName)}
                      </div>
                    )}
                    <span
                      title={isOnline ? "Online" : "Offline"}
                      className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full ring-2 ring-white ${
                        isOnline ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate font-bold text-slate-900">
                        {user.displayName}, {user.age}
                      </span>
                      {user.isVerified && (
                        <BadgeCheck className="h-4 w-4 shrink-0 text-sky-500" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      <span
                        className={
                          isOnline
                            ? "font-semibold text-emerald-600"
                            : "text-slate-500"
                        }
                      >
                        {isOnline ? "Online" : "Offline"}
                      </span>
                      {(user.city || user.distanceKm != null) && (
                        <span>
                          {" · "}
                          {[
                            user.city,
                            user.distanceKm != null ? `${user.distanceKm} km` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isCalling || inCall}
                    onClick={() => startVideoCallWithUser(user)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xs transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>{isCalling ? "Calling…" : "Video Call"}</span>
                  </button>
                </div>
              )
            })}
          </div>
        )}
        {messageModal}
        {coinModal}
        {celebrationModal}
      </div>
    )
  }

  return (
    <div className="w-full">
      <div className="flex flex-col items-center">
        {viewSwitcher}
      </div>

      {/* Search + Filter Bar (matches grid layout reference) */}
      <div className="mb-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name or location..."
            className="w-full rounded-xl border border-slate-200/90 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder-slate-400 shadow-2xs outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
          />
        </div>
        <Link
          href="/settings"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:border-pink-200 hover:bg-pink-50/40"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>Filter</span>
        </Link>
      </div>

      {/* Count + Coins / Boost Strip */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Users className="h-4 w-4 text-slate-400" />
          <span>
            <strong className="text-slate-900">{filteredCandidates.length}</strong> of{" "}
            {Math.max(totalCount, candidates.length).toLocaleString()} profiles
          </span>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Refresh profiles"
            className="ml-1 inline-flex items-center text-pink-600 hover:text-pink-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/wallet"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:border-pink-200"
          >
            <Coins className="h-3.5 w-3.5 text-amber-500" />
            <span>{wallet.coinBalance}</span>
          </Link>

          {wallet.isBoosted ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700">
              <Zap className="h-3 w-3 fill-current" />
              <span>Boosted</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={boostBusy}
              onClick={triggerBoost}
              className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-violet-700 disabled:opacity-50"
            >
              <Zap className="h-3 w-3" />
              <span>{boostBusy ? "…" : `Boost (${wallet.boostCoinCost})`}</span>
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="mb-3 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[3/4] animate-pulse rounded-2xl bg-slate-200/80"
            />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">{errorMsg}</h2>
          <div className="mt-4 flex justify-center gap-2.5">
            <Link
              href="/profile"
              className="rounded-full bg-pink-500 px-5 py-2 text-sm font-semibold text-white"
            >
              Complete Profile
            </Link>
            <button
              type="button"
              onClick={load}
              className="rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-700"
            >
              Retry
            </button>
          </div>
        </div>
      ) : filteredCandidates.length === 0 ? (
        <div className="mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-pink-50 text-pink-500">
            <Compass className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {searchQuery.trim()
              ? "No profiles match your search"
              : "No profiles match your filters"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {searchQuery.trim()
              ? "Try a different name or city."
              : "Try expanding your age or distance filters in Settings."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {searchQuery.trim() ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="rounded-full bg-pink-500 px-5 py-2 text-xs font-semibold text-white"
              >
                Clear search
              </button>
            ) : (
              <Link
                href="/settings"
                className="rounded-full bg-pink-500 px-5 py-2 text-xs font-semibold text-white"
              >
                Adjust filters
              </Link>
            )}
          </div>
        </div>
      ) : (
        /* 2-Column Mobile / 3-4 Column Desktop Portrait Grid */
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filteredCandidates.map((c) => {
            const isOnline = Boolean(onlineUsers[c.userId])
            const isBusy = busyUserId === c.userId
            const swipeStatus = c.mySwipeType ?? c.likedType ?? null
            const hasInteracted = swipeStatus !== null
            const primaryPhoto = c.photos[0] ?? null

            return (
              <article
                key={c.userId}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition hover:shadow-md"
              >
                {/* Portrait Photo + Bottom Scrim Info */}
                <button
                  type="button"
                  onClick={() => {
                    setViewPhotoIdx(0)
                    setViewProfileId(c.userId)
                  }}
                  className="group relative aspect-[3/4] w-full overflow-hidden bg-slate-900 text-left"
                >
                  {primaryPhoto ? (
                    <img
                      src={primaryPhoto}
                      alt={c.displayName}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-400 via-rose-400 to-amber-300 text-4xl font-bold text-white">
                      {getInitials(c.displayName)}
                    </div>
                  )}

                  {/* Subtle Top Badge (Matched / Liked / Super Liked / Passed / Boosted) */}
                  <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                    {c.isBoosted && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-violet-600/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                        <Zap className="h-2.5 w-2.5 fill-current" />
                        Top
                      </span>
                    )}
                    {c.isMatched ? (
                      <span className="rounded-full bg-emerald-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                        Matched
                      </span>
                    ) : swipeStatus === "SUPERLIKE" ? (
                      <span className="rounded-full bg-sky-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                        Super Liked
                      </span>
                    ) : swipeStatus === "LIKE" ? (
                      <span className="rounded-full bg-pink-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                        Liked
                      </span>
                    ) : swipeStatus === "PASS" ? (
                      <span className="rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold text-white/90">
                        Passed
                      </span>
                    ) : null}
                  </div>

                  {/* Bottom Name, City & Active Status Overlay */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-2.5 pt-12 text-white">
                    <div className="flex items-center gap-1">
                      <h2 className="truncate text-[15px] font-bold leading-tight">
                        {c.displayName}
                      </h2>
                      <span className="shrink-0 text-xs font-medium text-white/80">
                        {c.age}
                      </span>
                      {c.isVerified && (
                        <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      )}
                    </div>
                    {c.city && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-white/85">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{c.city}</span>
                      </p>
                    )}
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/75">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          isOnline ? "bg-emerald-400" : "bg-slate-400"
                        }`}
                      />
                      <span className={isOnline ? "font-semibold text-emerald-300" : ""}>
                        {isOnline ? "Online" : formatLastActive(c.lastActiveAt)}
                      </span>
                    </p>
                  </div>
                </button>

                {/* Two-Button Footer: Chat + Prominent Like (tap photo to view full profile) */}
                <div className="grid grid-cols-2 gap-1.5 p-2">
                  {c.isMatched && c.conversationId ? (
                    <Link
                      href={`/chat/${c.conversationId}`}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>Chat</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMsgDraft("")
                        setMsgError("")
                        setMsgTarget({
                          userId: c.userId,
                          displayName: c.displayName,
                        })
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>Chat</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleLikeAction(c, "LIKE")}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-2 py-2 text-xs font-bold text-white shadow-2xs transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
                  >
                    <ThumbsUp className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {isBusy ? "…" : hasInteracted ? "Like+" : "Like"}
                    </span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {profileDetailModal}
      {messageModal}
      {coinModal}
      {celebrationModal}
    </div>
  )
}
