"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  BadgeCheck,
  Coins,
  Compass,
  Heart,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
  Zap,
} from "lucide-react"

type Candidate = {
  userId: string
  displayName: string
  bio: string | null
  city: string | null
  age: number
  interests: string[]
  isVerified?: boolean
  isBoosted?: boolean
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

const SWIPE_THRESHOLD_X = 105
const SWIPE_THRESHOLD_Y = -95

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
  const [wallet, setWallet] = useState<DiscoverWallet>(initialWallet)
  const [boostBusy, setBoostBusy] = useState(false)
  const [coinPrompt, setCoinPrompt] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [index, setIndex] = useState(0)
  const [photoIdx, setPhotoIdx] = useState(0)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState("")
  const [matchModal, setMatchModal] = useState<MatchModal | null>(null)

  // Drag / animation state
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [exiting, setExiting] = useState<"LIKE" | "PASS" | "SUPERLIKE" | null>(
    null
  )
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)
  const movedRef = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg("")
    try {
      const res = await fetch("/api/discover")
      const data = await res.json()
      if (res.ok) {
        setCandidates(data.candidates ?? [])
        setIndex(0)
        setPhotoIdx(0)
      } else {
        setErrorMsg(data.error ?? "Could not load profiles")
      }
    } catch {
      setErrorMsg("Network error while loading profiles")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const current = candidates[index]
  const nextCard = candidates[index + 1]

  const commitSwipe = useCallback(
    async (type: "LIKE" | "PASS" | "SUPERLIKE") => {
      if (!current || exiting) return
      if (
        type === "SUPERLIKE" &&
        wallet.superLikeCoinCost > 0 &&
        wallet.coinBalance < wallet.superLikeCoinCost
      ) {
        setOffset({ x: 0, y: 0 })
        setCoinPrompt(
          `A Super Like costs ${wallet.superLikeCoinCost} coins. You currently have ${wallet.coinBalance} coins.`
        )
        return
      }

      const target = current
      setExiting(type)
      setDragging(false)

      // Fly card out smoothly
      if (type === "LIKE") setOffset({ x: 520, y: -20 })
      else if (type === "PASS") setOffset({ x: -520, y: -20 })
      else setOffset({ x: 0, y: -560 })

      const prevIndex = index
      setTimeout(() => {
        setIndex((i) => i + 1)
        setPhotoIdx(0)
        setOffset({ x: 0, y: 0 })
        setExiting(null)
      }, 240)

      try {
        const res = await fetch("/api/swipe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ swipeeId: target.userId, type }),
        })
        const data = await res.json()
        if (res.status === 402) {
          setIndex(prevIndex)
          setCoinPrompt(data.error ?? "Not enough coins for a Super Like.")
          return
        }
        if (typeof data.coinBalance === "number") {
          setWallet((w) => ({ ...w, coinBalance: data.coinBalance }))
        }
        if (res.ok && data.match) {
          setMatchModal({
            displayName: target.displayName,
            photo: target.photos[0] ?? null,
            conversationId: data.conversationId ?? null,
          })
        }
      } catch {
        // non-blocking
      }
    },
    [current, exiting, index, wallet.coinBalance, wallet.superLikeCoinCost]
  )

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
            typeof data.coinBalance === "number" ? data.coinBalance : w.coinBalance,
        }))
      }
    } finally {
      setBoostBusy(false)
    }
  }

  // Keyboard shortcuts for desktop ergonomics
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!current || matchModal || exiting) return
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault()
        commitSwipe("PASS")
      } else if (e.key === "ArrowRight") {
        e.preventDefault()
        commitSwipe("LIKE")
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        commitSwipe("SUPERLIKE")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [current, matchModal, exiting, commitSwipe])

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (exiting) return
    // Don't start drag on interactive buttons inside card
    if ((e.target as HTMLElement).closest("button")) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStartRef.current = { x: e.clientX, y: e.clientY }
    movedRef.current = false
    setDragging(true)
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || !dragStartRef.current) return
    const dx = e.clientX - dragStartRef.current.x
    const dy = e.clientY - dragStartRef.current.y
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) movedRef.current = true
    setOffset({ x: dx, y: dy })
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return
    setDragging(false)
    dragStartRef.current = null

    if (offset.x > SWIPE_THRESHOLD_X) {
      commitSwipe("LIKE")
    } else if (offset.x < -SWIPE_THRESHOLD_X) {
      commitSwipe("PASS")
    } else if (offset.y < SWIPE_THRESHOLD_Y && Math.abs(offset.x) < 90) {
      commitSwipe("SUPERLIKE")
    } else {
      // Tap left/right half of photo to cycle photos when it wasn't a drag
      if (!movedRef.current && current && current.photos.length > 1) {
        const rect = e.currentTarget.getBoundingClientRect()
        const relX = e.clientX - rect.left
        if (relX < rect.width * 0.4) {
          setPhotoIdx((p) => (p > 0 ? p - 1 : current.photos.length - 1))
        } else if (relX > rect.width * 0.6) {
          setPhotoIdx((p) => (p + 1) % current.photos.length)
        }
      }
      setOffset({ x: 0, y: 0 })
    }
  }

  if (loading) {
    return (
      <div className="w-full max-w-md animate-pulse space-y-4">
        <div className="h-[520px] w-full rounded-3xl bg-slate-200/80" />
        <div className="flex justify-center gap-4">
          <div className="h-14 w-14 rounded-full bg-slate-200/80" />
          <div className="h-14 w-14 rounded-full bg-slate-200/80" />
          <div className="h-14 w-14 rounded-full bg-slate-200/80" />
        </div>
      </div>
    )
  }

  if (errorMsg) {
    return (
      <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-pink-50 text-pink-500">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">{errorMsg}</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Make sure your profile is set up so we can find great matches for you.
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
    )
  }

  if (!current) {
    return (
      <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-pink-50 text-pink-500">
          <Compass className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">
          You&apos;re all caught up!
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          No more profiles match your current filters right now. Try expanding
          your distance or age range, or check back later.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:from-pink-600 hover:to-rose-600"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh deck</span>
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
    )
  }

  const rotation = offset.x / 18
  const likeOpacity = Math.min(Math.max((offset.x - 20) / 85, 0), 1)
  const nopeOpacity = Math.min(Math.max((-offset.x - 20) / 85, 0), 1)
  const superOpacity = Math.min(
    Math.max((-offset.y - 25) / 75, 0),
    Math.abs(offset.x) < 90 ? 1 : 0
  )

  const activePhoto = current.photos[photoIdx] ?? current.photos[0] ?? null

  return (
    <div className="w-full max-w-md select-none">
      {/* Compact Wallet & Boost Strip */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link
          href="/wallet"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-pink-200 hover:bg-pink-50/40"
        >
          <Coins className="h-3.5 w-3.5 text-amber-500" />
          <span>{wallet.coinBalance} coins</span>
        </Link>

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
              {boostBusy
                ? "Boosting…"
                : `Boost (${wallet.boostCoinCost} coins)`}
            </span>
          </button>
        )}
      </div>

      {/* Card Stack Container */}
      <div className="relative h-[520px] w-full sm:h-[560px]">
        {/* Next Card Peeking Behind */}
        {nextCard && (
          <div className="pointer-events-none absolute inset-0 scale-[0.96] translate-y-3 overflow-hidden rounded-3xl border border-slate-200/80 bg-white opacity-80 shadow-sm">
            {nextCard.photos[0] ? (
              <img
                src={nextCard.photos[0]}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-100 to-slate-100 text-5xl font-bold text-pink-300">
                {getInitials(nextCard.displayName)}
              </div>
            )}
          </div>
        )}

        {/* Active Draggable Card */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) rotate(${rotation}deg)`,
            transition: dragging
              ? "none"
              : "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
            touchAction: "none",
          }}
          className="absolute inset-0 cursor-grab overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-900 shadow-xl active:cursor-grabbing"
        >
          {/* Full-bleed Photo */}
          {activePhoto ? (
            <img
              src={activePhoto}
              alt={current.displayName}
              draggable={false}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-pink-400 via-rose-400 to-amber-300 text-white">
              <div className="text-6xl font-bold opacity-90">
                {getInitials(current.displayName)}
              </div>
              <span className="mt-2 text-xs font-medium uppercase tracking-widest opacity-75">
                No photo yet
              </span>
            </div>
          )}

          {/* Photo Progress Indicators */}
          {current.photos.length > 1 && (
            <div className="absolute inset-x-3 top-3 z-20 flex gap-1.5">
              {current.photos.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`View photo ${idx + 1}`}
                  onClick={() => setPhotoIdx(idx)}
                  className={`h-1.5 flex-1 rounded-full transition ${
                    idx === photoIdx ? "bg-white shadow-xs" : "bg-white/40"
                  }`}
                />
              ))}
            </div>
          )}

          {/* Boosted Indicator on Candidate */}
          {current.isBoosted && (
            <span className="pointer-events-none absolute right-3 top-7 z-20 inline-flex items-center gap-1 rounded-full bg-violet-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs backdrop-blur-xs">
              <Zap className="h-3 w-3 fill-current" />
              <span>Boosted</span>
            </span>
          )}

          {/* Swipe Stamps */}
          {likeOpacity > 0.05 && (
            <div
              style={{ opacity: likeOpacity }}
              className="pointer-events-none absolute left-6 top-12 z-20 -rotate-12 rounded-xl border-4 border-emerald-400 bg-emerald-500/20 px-4 py-1 text-2xl font-black tracking-widest text-emerald-300 backdrop-blur-[2px]"
            >
              LIKE
            </div>
          )}
          {nopeOpacity > 0.05 && (
            <div
              style={{ opacity: nopeOpacity }}
              className="pointer-events-none absolute right-6 top-12 z-20 rotate-12 rounded-xl border-4 border-rose-400 bg-rose-500/20 px-4 py-1 text-2xl font-black tracking-widest text-rose-300 backdrop-blur-[2px]"
            >
              NOPE
            </div>
          )}
          {superOpacity > 0.05 && (
            <div
              style={{ opacity: superOpacity }}
              className="pointer-events-none absolute bottom-44 left-1/2 z-20 -translate-x-1/2 rounded-xl border-4 border-sky-400 bg-sky-500/25 px-4 py-1 text-2xl font-black tracking-widest text-sky-200 backdrop-blur-[2px]"
            >
              SUPER LIKE
            </div>
          )}

          {/* Bottom Gradient Profile Overlay */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-5 pt-24 text-white">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-2xl font-bold tracking-tight">
                {current.displayName},{" "}
                <span className="font-normal text-white/90">{current.age}</span>
              </h2>
              {current.isVerified && (
                <BadgeCheck
                  aria-label="Verified profile"
                  className="h-5 w-5 shrink-0 fill-sky-500 text-white drop-shadow-xs"
                />
              )}
            </div>

            {(current.city || current.distanceKm != null) && (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-white/85">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {current.city ?? "Nearby"}
                  {current.distanceKm != null && ` · ${current.distanceKm} km away`}
                </span>
              </p>
            )}

            {current.bio && (
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-white/90">
                {current.bio}
              </p>
            )}

            {current.interests.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {current.interests.slice(0, 6).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-xs"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-6 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => commitSwipe("PASS")}
          aria-label="Pass"
          title="Pass (Left Arrow)"
          className="flex h-15 w-15 items-center justify-center rounded-full border border-slate-200 bg-white text-rose-500 shadow-md transition hover:scale-110 hover:bg-rose-50 active:scale-95"
        >
          <X className="h-7 w-7 stroke-[2.5]" />
        </button>

        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={() => commitSwipe("SUPERLIKE")}
            aria-label="Super Like"
            title={`Super Like (${wallet.superLikeCoinCost} coins · Up Arrow)`}
            className="flex h-13 w-13 items-center justify-center rounded-full border border-sky-200 bg-white text-sky-500 shadow-md transition hover:scale-110 hover:bg-sky-50 active:scale-95"
          >
            <Star className="h-6 w-6 fill-current" />
          </button>
          {wallet.superLikeCoinCost > 0 && (
            <span className="mt-1 text-[10px] font-semibold text-slate-400">
              {wallet.superLikeCoinCost} coins
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => commitSwipe("LIKE")}
          aria-label="Like"
          title="Like (Right Arrow)"
          className="flex h-15 w-15 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-lg transition hover:scale-110 hover:from-pink-600 hover:to-rose-600 active:scale-95"
        >
          <Heart className="h-7 w-7 fill-current" />
        </button>
      </div>

      <p className="mt-3 hidden text-center text-xs text-slate-400 sm:block">
        Drag card or use arrow keys: Left Pass · Up Super Like · Right Like
      </p>

      {/* Insufficient Coins Modal */}
      {coinPrompt && (
        <div
          onClick={() => setCoinPrompt(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
              <Coins className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              More coins needed
            </h3>
            <p className="mt-1.5 text-sm text-slate-500">{coinPrompt}</p>
            <div className="mt-5 space-y-2">
              <Link
                href="/wallet"
                className="block w-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600"
              >
                Recharge Coins
              </Link>
              <button
                type="button"
                onClick={() => setCoinPrompt(null)}
                className="block w-full rounded-full border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Maybe later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* It's a Match Modal */}
      {matchModal && (
        <div
          onClick={() => setMatchModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
          >
            <div className="text-xs font-bold uppercase tracking-widest text-pink-500">
              It&apos;s a Match!
            </div>
            <h3 className="mt-1 text-2xl font-extrabold text-slate-900">
              You &amp; {matchModal.displayName}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              You both liked each other — start the conversation now.
            </p>

            <div className="my-5 flex justify-center">
              {matchModal.photo ? (
                <img
                  src={matchModal.photo}
                  alt={matchModal.displayName}
                  className="h-28 w-28 rounded-full object-cover shadow-lg ring-4 ring-pink-200"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-3xl font-bold text-white shadow-lg ring-4 ring-pink-200">
                  {getInitials(matchModal.displayName)}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <Link
                href={
                  matchModal.conversationId
                    ? `/chat/${matchModal.conversationId}`
                    : "/matches"
                }
                className="block w-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600"
              >
                Send a message
              </Link>
              <button
                type="button"
                onClick={() => setMatchModal(null)}
                className="block w-full rounded-full border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Keep swiping
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
