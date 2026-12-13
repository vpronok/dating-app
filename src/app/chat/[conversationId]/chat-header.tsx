"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Flag,
  MapPin,
  MoreVertical,
  Phone,
  User,
  Video,
} from "lucide-react"
import { useSocket } from "@/components/socket-provider"
import { useCall } from "@/components/call-manager"

function formatLastSeen(iso?: string | null) {
  if (!iso) return "Offline"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "Offline"
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return "Offline · Active just now"
  if (diffMin < 60) return `Offline · Active ${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `Offline · Active ${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 7) return `Offline · Active ${diffDays}d ago`
  return `Offline · Last seen ${d.toLocaleDateString([], { month: "short", day: "numeric" })}`
}

const REASONS = [
  { value: "INAPPROPRIATE_CONTENT", label: "Inappropriate content" },
  { value: "HARASSMENT", label: "Harassment" },
  { value: "SPAM", label: "Spam" },
  { value: "FAKE_PROFILE", label: "Fake profile" },
  { value: "UNDERAGE", label: "Underage" },
  { value: "OTHER", label: "Other" },
]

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

export default function ChatHeader({
  conversationId,
  otherUserId,
  otherName,
  otherPhoto,
  otherCity,
  otherBio,
  otherVerified = false,
  otherLastActiveAt = null,
}: {
  conversationId: string
  otherUserId: string
  otherName: string
  otherPhoto: string | null
  otherCity?: string | null
  otherBio?: string | null
  otherVerified?: boolean
  otherLastActiveAt?: string | null
}) {
  const router = useRouter()
  const { connected, onlineUsers, lastSeenByUser, queryPresence } = useSocket()
  const { startCall, inCall } = useCall()
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [photoPreview, setPhotoPreview] = useState(false)
  const [reason, setReason] = useState("HARASSMENT")
  const [details, setDetails] = useState("")
  const [alsoBlock, setAlsoBlock] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  useEffect(() => {
    queryPresence([otherUserId])
  }, [otherUserId, connected, queryPresence])

  const isOnline = Boolean(onlineUsers[otherUserId])
  const lastSeenIso = lastSeenByUser[otherUserId] ?? otherLastActiveAt

  useEffect(() => {
    if (!menuOpen) return
    function onDocClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", onDocClick)
    return () => document.removeEventListener("mousedown", onDocClick)
  }, [menuOpen])

  async function block() {
    if (!confirm(`Block ${otherName}? You won't see each other again.`)) return
    setBusy(true)
    const res = await fetch("/api/block", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetId: otherUserId }),
    })
    setBusy(false)
    if (res.ok) router.push("/matches")
    else setMsg("Could not block")
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await fetch("/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetId: otherUserId, reason, details }),
    })
    if (res.ok && alsoBlock) {
      await fetch("/api/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId: otherUserId }),
      })
    }
    setBusy(false)
    if (res.ok) {
      if (alsoBlock) router.push("/matches")
      else {
        setReporting(false)
        setMenuOpen(false)
        setMsg("Report submitted")
      }
    } else {
      setMsg("Could not submit report")
    }
  }

  return (
    <header className="relative z-10 shrink-0 border-b border-slate-200/80 bg-white/95 px-3 py-3 backdrop-blur-md sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/matches"
            aria-label="Back to matches"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          <button
            type="button"
            onClick={() => setPhotoPreview(true)}
            className="flex min-w-0 items-center gap-3 rounded-xl py-0.5 pr-2 text-left transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-pink-300"
            title={`View ${otherName}'s profile`}
          >
            <div className="relative shrink-0">
              {otherPhoto ? (
                <img
                  src={otherPhoto}
                  alt={otherName}
                  className="h-10 w-10 rounded-full object-cover ring-2 ring-pink-100 sm:h-11 sm:w-11"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-sm font-semibold text-white ring-2 ring-pink-100 sm:h-11 sm:w-11">
                  {getInitials(otherName)}
                </div>
              )}
              <span
                title={isOnline ? "Online" : "Offline"}
                className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-white ${
                  isOnline ? "bg-emerald-500" : "bg-slate-300"
                }`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                  {otherName}
                </h1>
                {otherVerified && (
                  <BadgeCheck
                    aria-label="Verified profile"
                    className="h-4 w-4 shrink-0 fill-sky-500 text-white"
                  />
                )}
              </div>
              <p className="flex items-center gap-1.5 truncate text-xs">
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    isOnline ? "text-emerald-600" : "text-slate-500"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isOnline ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  />
                  <span>{isOnline ? "Online" : formatLastSeen(lastSeenIso)}</span>
                </span>
                {otherCity && (
                  <span className="hidden items-center gap-0.5 text-slate-400 sm:inline-flex">
                    <span>·</span>
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{otherCity}</span>
                  </span>
                )}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={inCall}
            onClick={() =>
              startCall({
                conversationId,
                otherUserId,
                otherName,
                otherPhoto,
                mode: "AUDIO",
              })
            }
            aria-label={`Voice call ${otherName}`}
            title="Voice call (Free for Premium · coins/min standard)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-pink-50 hover:text-pink-600 disabled:opacity-40"
          >
            <Phone className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            disabled={inCall}
            onClick={() =>
              startCall({
                conversationId,
                otherUserId,
                otherName,
                otherPhoto,
                mode: "VIDEO",
              })
            }
            aria-label={`Video call ${otherName}`}
            title="Video call (Free for Premium · coins/min standard)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-pink-50 hover:text-pink-600 disabled:opacity-40"
          >
            <Video className="h-5 w-5" />
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((o) => !o)
                setReporting(false)
              }}
              aria-label="Conversation options"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <MoreVertical className="h-5 w-5" />
            </button>

            {menuOpen && !reporting && (
              <div className="absolute right-0 top-11 z-20 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setPhotoPreview(true)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-100"
                >
                  <User className="h-4 w-4 text-slate-400" />
                  <span>View profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReporting(true)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-100"
                >
                  <Flag className="h-4 w-4 text-slate-400" />
                  <span>Report {otherName}</span>
                </button>
                <button
                  type="button"
                  onClick={block}
                  disabled={busy}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                >
                  <Ban className="h-4 w-4" />
                  <span>Block {otherName}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {msg && (
        <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
          {msg}
        </p>
      )}

      {reporting && (
        <form
          onSubmit={submitReport}
          className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Report {otherName}
          </div>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          >
            {REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Details (optional)"
            rows={2}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={alsoBlock}
              onChange={(e) => setAlsoBlock(e.target.checked)}
              className="rounded border-slate-300 text-pink-500"
            />
            Also block this user
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-red-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              Submit report
            </button>
            <button
              type="button"
              onClick={() => {
                setReporting(false)
                setMenuOpen(false)
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {photoPreview && (
        <div
          onClick={() => setPhotoPreview(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {otherPhoto ? (
              <img
                src={otherPhoto}
                alt={otherName}
                className="max-h-[65vh] w-full object-cover"
              />
            ) : (
              <div className="flex h-56 items-center justify-center bg-gradient-to-br from-pink-400 to-rose-500 text-5xl font-bold text-white">
                {getInitials(otherName)}
              </div>
            )}
            <div className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-bold text-slate-900">{otherName}</div>
                  {otherCity && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{otherCity}</span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPhotoPreview(false)}
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                >
                  Close
                </button>
              </div>
              {otherBio && (
                <p className="text-sm leading-relaxed text-slate-600">{otherBio}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
