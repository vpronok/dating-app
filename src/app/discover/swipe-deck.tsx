"use client"

import { useCallback, useEffect, useState } from "react"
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
  Send,
  SlidersHorizontal,
  Sparkles,
  Star,
  ThumbsUp,
  Video,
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

export default function SwipeDeck({
  initialWallet,
}: {
  initialWallet: DiscoverWallet
}) {
  const router = useRouter()
  const { onlineUsers, queryPresence } = useSocket()
  const { startCall, inCall } = useCall()
  const [view, setView] = useState<"feed" | "video">("feed")
  const [videoUsers, setVideoUsers] = useState<VideoCallUser[]>([])
  const [videoLoading, setVideoLoading] = useState(false)
  const [callingUserId, setCallingUserId] = useState<string | null>(null)
  const [videoError, setVideoError] = useState<string | null>(null)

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
  const [photoIndexByUser, setPhotoIndexByUser] = useState<Record<string, number>>({})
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

      // Keep the profile right in the feed and update its status badge in place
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

  function stepPhoto(userId: string, total: number, delta: number) {
    if (total <= 1) return
    setPhotoIndexByUser((prev) => {
      const cur = prev[userId] ?? 0
      const next = (cur + delta + total) % total
      return { ...prev, [userId]: next }
    })
  }

  const viewSwitcher = (
    <div className="mb-4 grid w-full grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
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
      <div className="w-full max-w-md">
        {viewSwitcher}
        {videoError && (
          <div className="mb-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {videoError}
          </div>
        )}
        <div className="mb-3 flex items-center justify-between px-1">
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
          <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500">
            Loading people available to video call…
          </div>
        ) : sortedVideoUsers.length === 0 ? (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs">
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
          <div className="space-y-3">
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
    <div className="w-full max-w-md">
      {viewSwitcher}

      {/* Header + Compact Wallet & Boost Strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            href="/wallet"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-pink-200 hover:bg-pink-50/40"
          >
            <Coins className="h-3.5 w-3.5 text-amber-500" />
            <span>{wallet.coinBalance} coins</span>
          </Link>

          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {wallet.isBoosted ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-700">
            <Zap className="h-3.5 w-3.5 fill-current" />
            <span>
              Boosted until{" "}
              {wallet.boostedUntil
                ? new Date(wallet.boostedUntil).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "active"}
            </span>
          </span>
        ) : (
          <button
            type="button"
            disabled={boostBusy}
            onClick={triggerBoost}
            className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>
              {boostBusy ? "Boosting…" : `Boost (${wallet.boostCoinCost})`}
            </span>
          </button>
        )}
      </div>

      {toastMsg && (
        <div className="mb-3 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 shadow-2xs">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="animate-pulse space-y-5">
          <div className="h-[480px] w-full rounded-3xl bg-slate-200/80" />
          <div className="h-[480px] w-full rounded-3xl bg-slate-200/70" />
        </div>
      ) : errorMsg ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-pink-50 text-pink-500">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">{errorMsg}</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Make sure your profile is complete so we can find great matches for you.
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            <Link
              href="/profile"
              className="rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:from-pink-600 hover:to-rose-600"
            >
              Complete Profile
            </Link>
            <button
              type="button"
              onClick={load}
              className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        </div>
      ) : candidates.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-pink-50 text-pink-500">
            <Compass className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            No profiles match your filters
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Try expanding your distance or age range in Settings, or switch to the Video Call tab.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:from-pink-600 hover:to-rose-600"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Refresh</span>
            </button>
            <Link
              href="/settings"
              className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Adjust filters</span>
            </Link>
          </div>
        </div>
      ) : (
        /* Vertical Top-Down Scroll Feed */
        <div className="space-y-6">
          <p className="px-1 text-xs font-medium text-slate-500">
            Scroll down to explore profiles · {candidates.length}{" "}
            {candidates.length === 1 ? "person" : "people"} found
          </p>

          {candidates.map((c) => {
            const photoIdx = photoIndexByUser[c.userId] ?? 0
            const activePhoto = c.photos[photoIdx] ?? c.photos[0] ?? null
            const isOnline = Boolean(onlineUsers[c.userId])
            const isBusy = busyUserId === c.userId
            const swipeStatus = c.mySwipeType ?? c.likedType ?? null
            const hasPreviouslyInteracted = swipeStatus !== null

            return (
              <article
                key={c.userId}
                className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-md"
              >
                {/* Photo Area */}
                <div className="relative h-[420px] w-full bg-slate-900 sm:h-[460px]">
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

                  {/* Multi-Photo Progress Bars + Prev/Next Tap Controls */}
                  {c.photos.length > 1 && (
                    <>
                      <div className="absolute inset-x-3 top-3 flex gap-1.5">
                        {c.photos.map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1 flex-1 rounded-full transition ${
                              idx === photoIdx ? "bg-white" : "bg-white/40"
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-label="Previous photo"
                        onClick={() => stepPhoto(c.userId, c.photos.length, -1)}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/35 p-1.5 text-white backdrop-blur-xs transition hover:bg-black/55"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next photo"
                        onClick={() => stepPhoto(c.userId, c.photos.length, 1)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/35 p-1.5 text-white backdrop-blur-xs transition hover:bg-black/55"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}

                  {/* Status Badges (Top Left / Top Right) */}
                  <div className="absolute left-3.5 top-6 flex flex-wrap gap-1.5">
                    {isOnline && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        Online
                      </span>
                    )}
                    {c.isBoosted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-600/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        <Zap className="h-3 w-3 fill-current" />
                        Boosted
                      </span>
                    )}
                    {c.isMatched ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        <Sparkles className="h-3 w-3" />
                        Matched
                      </span>
                    ) : swipeStatus === "SUPERLIKE" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        <Star className="h-3 w-3 fill-current" />
                        You Super Liked
                      </span>
                    ) : swipeStatus === "LIKE" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-pink-500/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        <ThumbsUp className="h-3 w-3" />
                        You Liked
                      </span>
                    ) : swipeStatus === "PASS" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-800/85 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        Previously Passed
                      </span>
                    ) : null}
                  </div>

                  {/* Bottom Gradient Overlay for Name & Location */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pb-4 pt-16 text-white">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-2xl font-extrabold tracking-tight">
                        {c.displayName}, {c.age}
                      </h2>
                      {c.isVerified && (
                        <BadgeCheck className="h-5 w-5 shrink-0 text-sky-400" />
                      )}
                    </div>
                    {(c.city || c.distanceKm != null) && (
                      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-white/90">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {[
                            c.city,
                            c.distanceKm != null ? `${c.distanceKm} km away` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Details + Prominent Like Action Bar (No Dislike / X Button) */}
                <div className="space-y-3.5 p-4">
                  {c.bio && (
                    <p className="line-clamp-3 text-sm leading-relaxed text-slate-600">
                      {c.bio}
                    </p>
                  )}

                  {c.interests.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.interests.slice(0, 6).map((interest) => (
                        <span
                          key={interest}
                          className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Action Row: Prominent LIKE button + Super Like + Message/Chat */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleLikeAction(c, "LIKE")}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600 active:scale-[0.98] disabled:opacity-50"
                    >
                      <ThumbsUp className="h-4.5 w-4.5" />
                      <span>
                        {isBusy
                          ? "Sending…"
                          : hasPreviouslyInteracted
                            ? "Like Again"
                            : "Like"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleLikeAction(c, "SUPERLIKE")}
                      title={`Super Like (${wallet.superLikeCoinCost} coins)`}
                      className="inline-flex items-center justify-center gap-1 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-xs font-bold text-sky-700 transition hover:bg-sky-100 disabled:opacity-50"
                    >
                      <Star className="h-4 w-4" />
                      <span>{wallet.superLikeCoinCost}</span>
                    </button>

                    {c.isMatched && c.conversationId ? (
                      <Link
                        href={`/chat/${c.conversationId}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-4 w-4" />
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
                        title="Send Message Request"
                        className="inline-flex items-center justify-center gap-1 rounded-2xl border border-violet-200 bg-violet-50 px-3.5 py-3 text-xs font-bold text-violet-700 transition hover:bg-violet-100"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Message</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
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
