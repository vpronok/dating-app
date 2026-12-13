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
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { Socket } from "socket.io-client"
import { Room, RoomEvent, Track } from "livekit-client"
import {
  AlertTriangle,
  BadgeCheck,
  Coins,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Video,
  VideoOff,
} from "lucide-react"
import {
  VIDEO_CALL_QUALITY_OPTIONS,
  type VideoCallQuality,
} from "@/lib/livekit"

export type CallMode = "AUDIO" | "VIDEO"

type StartCallInput = {
  conversationId: string
  otherUserId: string
  otherName: string
  otherPhoto: string | null
  mode: CallMode
}

type IncomingCall = {
  callId: string
  conversationId: string
  roomName: string
  mode: CallMode
  coinsPerMinute: number
  caller: {
    id: string
    displayName: string
    photo: string | null
    isVerified: boolean
  }
}

type ActiveCallState = {
  callId: string
  conversationId: string
  roomName: string
  mode: CallMode
  role: "CALLER" | "CALLEE"
  otherUserId: string
  otherName: string
  otherPhoto: string | null
  phase: "RINGING" | "CONNECTING" | "CONNECTED"
  coinsPerMinute: number
  isPremium: boolean
  coinBalance: number | null
  minutesBilled: number
}

type CallContextValue = {
  startCall: (input: StartCallInput) => Promise<void>
  inCall: boolean
}

const CallContext = createContext<CallContextValue>({
  startCall: async () => {},
  inCall: false,
})

function formatTimer(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

function getPreset(q: VideoCallQuality) {
  return (
    VIDEO_CALL_QUALITY_OPTIONS.find((o) => o.value === q) ??
    VIDEO_CALL_QUALITY_OPTIONS[0]
  )
}

export function CallProvider({
  socket,
  children,
}: {
  socket: Socket | null
  children: React.ReactNode
}) {
  const router = useRouter()
  const [incoming, setIncoming] = useState<IncomingCall | null>(null)
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null)
  const [quality, setQuality] = useState<VideoCallQuality>("DATA_SAVER")
  const [showQualityMenu, setShowQualityMenu] = useState(false)
  const [micMuted, setMicMuted] = useState(false)
  const [camEnabled, setCamEnabled] = useState(true)
  const [remoteHasVideo, setRemoteHasVideo] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [lowBalanceWarning, setLowBalanceWarning] = useState<string | null>(null)
  const [mediaWarning, setMediaWarning] = useState<string | null>(null)
  const [noticeModal, setNoticeModal] = useState<{
    title: string
    body: string
    showWalletLink?: boolean
  } | null>(null)

  const roomRef = useRef<Room | null>(null)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)
  const activeCallRef = useRef<ActiveCallState | null>(null)
  const qualityRef = useRef<VideoCallQuality>("DATA_SAVER")

  useEffect(() => {
    activeCallRef.current = activeCall
  }, [activeCall])

  useEffect(() => {
    qualityRef.current = quality
  }, [quality])

  const cleanupRoom = useCallback(() => {
    const r = roomRef.current
    if (r) {
      r.removeAllListeners()
      r.disconnect().catch(() => {})
      roomRef.current = null
    }
    setRemoteHasVideo(false)
    setMicMuted(false)
    setShowQualityMenu(false)
    setLowBalanceWarning(null)
    setMediaWarning(null)
    setElapsedSec(0)
  }, [])

  const primeMediaPermission = useCallback(async (wantVideo: boolean) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: wantVideo,
      })
      stream.getTracks().forEach((t) => t.stop())
      setMediaWarning(null)
    } catch {
      if (wantVideo) {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true })
          audioOnly.getTracks().forEach((t) => t.stop())
          setMediaWarning("Camera unavailable or blocked — continuing with audio.")
        } catch {
          // Handled gracefully when connecting to LiveKit
        }
      }
    }
  }, [])

  // Elapsed timer while CONNECTED
  useEffect(() => {
    if (activeCall?.phase !== "CONNECTED") return
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [activeCall?.phase])

  const applyVideoQuality = useCallback(
    async (room: Room, nextQuality: VideoCallQuality, wantVideo: boolean) => {
      setQuality(nextQuality)
      if (!wantVideo || nextQuality === "AUDIO_ONLY") {
        await room.localParticipant.setCameraEnabled(false).catch(() => {})
        setCamEnabled(false)
        return
      }
      const preset = getPreset(nextQuality)
      await room.localParticipant
        .setCameraEnabled(
          true,
          {
            resolution: {
              width: preset.width,
              height: preset.height,
              frameRate: preset.frameRate,
            },
          },
          {
            videoEncoding: {
              maxBitrate: preset.maxBitrate,
              maxFramerate: preset.frameRate,
            },
          }
        )
        .catch(() => {})
      setCamEnabled(true)

      const localPub = room.localParticipant.getTrackPublication(Track.Source.Camera)
      if (localPub?.track && localVideoRef.current) {
        localPub.track.attach(localVideoRef.current)
      }
    },
    []
  )

  const connectLiveKit = useCallback(
    async (call: ActiveCallState, wantVideo: boolean) => {
      try {
        const res = await fetch("/api/calls/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: call.conversationId,
            roomName: call.roomName,
            mode: wantVideo ? "VIDEO" : "AUDIO",
            role: call.role,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          socket?.emit("call:end", { callId: call.callId, reason: "ERROR" })
          cleanupRoom()
          setActiveCall(null)
          setNoticeModal({
            title:
              res.status === 402 ? "More coins needed" : "Could not connect call",
            body: data.error ?? "Voice & video calling is unavailable right now.",
            showWalletLink: res.status === 402,
          })
          return
        }

        const initialQuality = (data.videoCallQuality as VideoCallQuality) || "DATA_SAVER"
        setQuality(initialQuality)

        const room = new Room({
          adaptiveStream: true,
          dynacast: true,
        })
        roomRef.current = room

        room.on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind === Track.Kind.Video && remoteVideoRef.current) {
            track.attach(remoteVideoRef.current)
            setRemoteHasVideo(true)
          } else if (track.kind === Track.Kind.Audio && remoteAudioRef.current) {
            track.attach(remoteAudioRef.current)
          }
        })

        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach()
          if (track.kind === Track.Kind.Video) {
            setRemoteHasVideo(false)
          }
        })

        room.on(RoomEvent.LocalTrackPublished, (pub) => {
          if (pub.source === Track.Source.Camera && pub.track && localVideoRef.current) {
            pub.track.attach(localVideoRef.current)
          }
        })

        room.on(RoomEvent.Disconnected, () => {
          setRemoteHasVideo(false)
        })

        await room.connect(data.url, data.token)
        await room.startAudio().catch(() => {})
        try {
          await room.localParticipant.setMicrophoneEnabled(true)
          setMicMuted(false)
          setMediaWarning(null)
        } catch (micErr) {
          console.warn("Microphone enable failed:", micErr)
          setMicMuted(true)
          const rawMicMsg = micErr instanceof Error ? micErr.message : ""
          setMediaWarning(
            /permission|notallowed|denied/i.test(rawMicMsg)
              ? "Microphone blocked by browser or OS. Allow mic in the address bar (lock/settings icon) and tap Unmute."
              : "No working microphone found. You can still listen — connect a mic and tap Unmute."
          )
        }

        const shouldEnableCam = wantVideo && initialQuality !== "AUDIO_ONLY"
        await applyVideoQuality(room, initialQuality, shouldEnableCam)

        // Attach any already-published remote tracks
        room.remoteParticipants.forEach((participant) => {
          participant.trackPublications.forEach((pub) => {
            if (pub.track) {
              if (pub.track.kind === Track.Kind.Video && remoteVideoRef.current) {
                pub.track.attach(remoteVideoRef.current)
                setRemoteHasVideo(true)
              } else if (pub.track.kind === Track.Kind.Audio && remoteAudioRef.current) {
                pub.track.attach(remoteAudioRef.current)
              }
            }
          })
        })

        setActiveCall((prev) =>
          prev && prev.callId === call.callId
            ? {
                ...prev,
                phase: "CONNECTED",
                coinsPerMinute: data.callCoinsPerMinute ?? prev.coinsPerMinute,
                isPremium: Boolean(data.isPremium),
                coinBalance: data.coinBalance ?? prev.coinBalance,
              }
            : prev
        )
      } catch (err) {
        console.error("LiveKit connect error:", err)
        socket?.emit("call:end", { callId: call.callId, reason: "ERROR" })
        cleanupRoom()
        setActiveCall(null)
        const rawMsg = err instanceof Error ? err.message : ""
        const isPermErr =
          /permission|notallowed|denied/i.test(rawMsg) ||
          (err instanceof DOMException && err.name === "NotAllowedError")
        setNoticeModal({
          title: isPermErr
            ? "Microphone or camera permission blocked"
            : "Call connection failed",
          body: isPermErr
            ? "Please allow microphone (and camera for video) access in your browser's site permissions, then try calling again."
            : rawMsg || "Please allow camera/microphone permissions and check your connection.",
        })
      }
    },
    [applyVideoQuality, cleanupRoom, socket]
  )

  // Socket.io call signaling listeners
  useEffect(() => {
    if (!socket) return

    const onIncoming = (payload: IncomingCall) => {
      if (activeCallRef.current) {
        socket.emit("call:decline", { callId: payload.callId })
        return
      }
      setIncoming(payload)
    }

    const onAccepted = (payload: {
      callId: string
      conversationId: string
      roomName: string
      mode: CallMode
    }) => {
      const current = activeCallRef.current
      if (!current || current.callId !== payload.callId) return
      if (current.role === "CALLER" && current.phase === "RINGING") {
        const next: ActiveCallState = { ...current, phase: "CONNECTING" }
        setActiveCall(next)
        connectLiveKit(next, current.mode === "VIDEO")
      }
    }

    const onBilling = (payload: {
      callId: string
      coinBalance?: number
      minutesBilled: number
      coinsPerMinute: number
      isPremium: boolean
    }) => {
      setActiveCall((prev) =>
        prev && prev.callId === payload.callId
          ? {
              ...prev,
              coinBalance:
                payload.coinBalance !== undefined
                  ? payload.coinBalance
                  : prev.coinBalance,
              minutesBilled: payload.minutesBilled,
              coinsPerMinute: payload.coinsPerMinute,
              isPremium: payload.isPremium,
            }
          : prev
      )
    }

    const onLowBalance = (payload: { callId: string; message?: string }) => {
      if (activeCallRef.current?.callId === payload.callId) {
        setLowBalanceWarning(
          payload.message ?? "Low balance: less than 1 minute remaining."
        )
      }
    }

    const onEnded = (payload: { callId: string; reason?: string }) => {
      setIncoming((inc) => (inc?.callId === payload.callId ? null : inc))
      const cur = activeCallRef.current
      if (!cur || cur.callId !== payload.callId) return

      cleanupRoom()
      setActiveCall(null)

      if (payload.reason === "INSUFFICIENT_COINS") {
        setNoticeModal({
          title: "Call ended — out of coins",
          body: "Your coin balance reached 0. Top up coins or upgrade to Premium for unlimited free voice & video calls.",
          showWalletLink: true,
        })
      } else if (payload.reason === "NO_ANSWER") {
        setNoticeModal({
          title: "No answer",
          body: `${cur.otherName} didn't answer right now. Try sending a message instead.`,
        })
      } else if (payload.reason === "DECLINED") {
        setNoticeModal({
          title: "Call declined",
          body: `${cur.otherName} declined the call.`,
        })
      }
    }

    socket.on("call:incoming", onIncoming)
    socket.on("call:accepted", onAccepted)
    socket.on("call:billing", onBilling)
    socket.on("call:low-balance", onLowBalance)
    socket.on("call:ended", onEnded)

    return () => {
      socket.off("call:incoming", onIncoming)
      socket.off("call:accepted", onAccepted)
      socket.off("call:billing", onBilling)
      socket.off("call:low-balance", onLowBalance)
      socket.off("call:ended", onEnded)
    }
  }, [cleanupRoom, connectLiveKit, socket])

  const startCall = useCallback(
    async (input: StartCallInput) => {
      if (!socket?.connected) {
        setNoticeModal({
          title: "Connecting to real-time server",
          body: "Please wait a second for chat to connect, then try calling again.",
        })
        return
      }
      if (activeCallRef.current) return

      // Trigger browser mic/camera permission prompt directly inside the user click gesture
      await primeMediaPermission(input.mode === "VIDEO")

      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        setNoticeModal({
          title: "Call server did not respond",
          body: "Please try again in a moment. Make sure the latest SparkLovo socket server is running.",
        })
      }, 8000)

      socket.emit(
        "call:invite",
        { conversationId: input.conversationId, mode: input.mode },
        (ack: {
          ok?: boolean
          callId?: string
          roomName?: string
          coinsPerMinute?: number
          isPremium?: boolean
          coinBalance?: number
          error?: string
          code?: string
        }) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          if (!ack?.ok || !ack.callId || !ack.roomName) {
            setNoticeModal({
              title:
                ack?.code === "INSUFFICIENT_COINS"
                  ? "More coins needed to call"
                  : "Could not start call",
              body: ack?.error ?? "Unable to place call right now.",
              showWalletLink: ack?.code === "INSUFFICIENT_COINS",
            })
            return
          }
          setActiveCall({
            callId: ack.callId,
            conversationId: input.conversationId,
            roomName: ack.roomName,
            mode: input.mode,
            role: "CALLER",
            otherUserId: input.otherUserId,
            otherName: input.otherName,
            otherPhoto: input.otherPhoto,
            phase: "RINGING",
            coinsPerMinute: ack.coinsPerMinute ?? 10,
            isPremium: Boolean(ack.isPremium),
            coinBalance: ack.coinBalance ?? null,
            minutesBilled: 0,
          })
        }
      )
    },
    [primeMediaPermission, socket]
  )

  const acceptIncoming = useCallback(
    async (withVideo: boolean) => {
      if (!incoming || !socket) return
      const inc = incoming
      setIncoming(null)

      // Trigger browser mic/camera permission prompt directly inside the click gesture
      await primeMediaPermission(withVideo)

      socket.emit(
        "call:accept",
        { callId: inc.callId },
        (ack: { ok?: boolean; error?: string }) => {
          if (!ack?.ok) {
            setNoticeModal({
              title: "Call unavailable",
              body: ack?.error ?? "This call ended before it could connect.",
            })
            return
          }
          const next: ActiveCallState = {
            callId: inc.callId,
            conversationId: inc.conversationId,
            roomName: inc.roomName,
            mode: withVideo ? "VIDEO" : "AUDIO",
            role: "CALLEE",
            otherUserId: inc.caller.id,
            otherName: inc.caller.displayName,
            otherPhoto: inc.caller.photo,
            phase: "CONNECTING",
            coinsPerMinute: inc.coinsPerMinute,
            isPremium: true, // Callee is never charged
            coinBalance: null,
            minutesBilled: 0,
          }
          setActiveCall(next)
          connectLiveKit(next, withVideo)
        }
      )
    },
    [connectLiveKit, incoming, primeMediaPermission, socket]
  )

  const declineIncoming = useCallback(() => {
    if (!incoming || !socket) return
    socket.emit("call:decline", { callId: incoming.callId })
    setIncoming(null)
  }, [incoming, socket])

  const endActiveCall = useCallback(() => {
    const cur = activeCallRef.current
    if (!cur) return
    if (cur.phase === "RINGING" && cur.role === "CALLER") {
      socket?.emit("call:cancel", { callId: cur.callId })
    } else {
      socket?.emit("call:end", { callId: cur.callId, reason: "ENDED" })
    }
    cleanupRoom()
    setActiveCall(null)
  }, [cleanupRoom, socket])

  const blockAndReportInCall = useCallback(async () => {
    const cur = activeCallRef.current
    if (!cur) return
    if (
      !confirm(
        `End call, report, and block ${cur.otherName}? They won't be able to contact you again.`
      )
    ) {
      return
    }
    socket?.emit("call:end", { callId: cur.callId, reason: "BLOCKED" })
    cleanupRoom()
    setActiveCall(null)

    await Promise.all([
      fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetId: cur.otherUserId,
          reason: "INAPPROPRIATE_CONTENT",
          details: "Reported during voice/video call",
        }),
      }).catch(() => {}),
      fetch("/api/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId: cur.otherUserId }),
      }).catch(() => {}),
    ])
    router.push("/matches")
  }, [cleanupRoom, router, socket])

  const toggleMic = useCallback(async () => {
    const r = roomRef.current
    if (!r) return
    const nextMuted = !micMuted
    try {
      await r.localParticipant.setMicrophoneEnabled(!nextMuted)
      setMicMuted(nextMuted)
      if (!nextMuted) setMediaWarning(null)
    } catch {
      setMicMuted(true)
      setMediaWarning(
        "Microphone is still blocked. Allow mic access in your browser's address bar and OS privacy settings."
      )
    }
  }, [micMuted])

  const toggleCam = useCallback(async () => {
    const r = roomRef.current
    if (!r) return
    const nextEnabled = !camEnabled
    const q = qualityRef.current === "AUDIO_ONLY" && nextEnabled ? "DATA_SAVER" : qualityRef.current
    await applyVideoQuality(r, q, nextEnabled)
  }, [applyVideoQuality, camEnabled])

  const changeQualityInCall = useCallback(
    async (nextQuality: VideoCallQuality) => {
      setShowQualityMenu(false)
      const r = roomRef.current
      if (r) {
        await applyVideoQuality(r, nextQuality, nextQuality !== "AUDIO_ONLY")
      } else {
        setQuality(nextQuality)
      }
    },
    [applyVideoQuality]
  )

  const value = useMemo(
    () => ({ startCall, inCall: Boolean(activeCall || incoming) }),
    [startCall, activeCall, incoming]
  )

  return (
    <CallContext.Provider value={value}>
      {children}

      {/* Hidden audio element for remote voice */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Incoming Call Modal (explicit consent — never auto-answered) */}
      {incoming && !activeCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full bg-pink-50 px-3 py-1 text-xs font-semibold text-pink-600">
              <PhoneIncoming className="h-3.5 w-3.5" />
              <span>
                Incoming {incoming.mode === "VIDEO" ? "Video" : "Voice"} Call
              </span>
            </div>

            <div className="my-4 flex justify-center">
              {incoming.caller.photo ? (
                <img
                  src={incoming.caller.photo}
                  alt={incoming.caller.displayName}
                  className="h-24 w-24 rounded-full object-cover ring-4 ring-pink-200"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-3xl font-bold text-white ring-4 ring-pink-200">
                  {incoming.caller.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-1.5">
              <h3 className="text-xl font-bold text-slate-900">
                {incoming.caller.displayName}
              </h3>
              {incoming.caller.isVerified && (
                <BadgeCheck className="h-5 w-5 fill-sky-500 text-white" />
              )}
            </div>

            <p className="mt-1 inline-flex items-center justify-center gap-1 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Private live call · Not recorded · Free to answer
            </p>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={declineIncoming}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700"
              >
                <PhoneOff className="h-4 w-4" />
                Decline
              </button>
              <button
                type="button"
                onClick={() => acceptIncoming(false)}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                title="Answer Audio Only"
              >
                <Phone className="h-4 w-4" />
                Audio
              </button>
              {incoming.mode === "VIDEO" && (
                <button
                  type="button"
                  onClick={() => acceptIncoming(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:from-pink-600 hover:to-rose-600"
                  title="Answer with Video"
                >
                  <Video className="h-4 w-4" />
                  Video
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active / Ringing Call Fullscreen Overlay */}
      {activeCall && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white">
          {/* Top Call Bar */}
          <div className="relative z-10 flex items-center justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent px-4 py-4 sm:px-6">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">{activeCall.otherName}</h2>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
                  {activeCall.phase === "RINGING"
                    ? "Ringing…"
                    : activeCall.phase === "CONNECTING"
                      ? "Connecting…"
                      : formatTimer(elapsedSec)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Not recorded
                </span>
                {activeCall.role === "CALLER" && (
                  <span>
                    ·{" "}
                    {activeCall.isPremium
                      ? "Premium (Free)"
                      : `${activeCall.coinsPerMinute} coins/min${
                          activeCall.coinBalance !== null
                            ? ` · Bal: ${activeCall.coinBalance}`
                            : ""
                        }`}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Live Video Quality Switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowQualityMenu((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>{getPreset(quality).label.split(" ")[0]}</span>
                </button>
                {showQualityMenu && (
                  <div className="absolute right-0 top-10 z-20 w-56 rounded-2xl border border-white/15 bg-slate-900 p-2 shadow-2xl">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Video Data Quality
                    </div>
                    {VIDEO_CALL_QUALITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => changeQualityInCall(opt.value)}
                        className={`mt-1 block w-full rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          quality === opt.value
                            ? "bg-pink-500 text-white"
                            : "text-slate-200 hover:bg-white/10"
                        }`}
                      >
                        <div className="font-semibold">{opt.label}</div>
                        <div className="text-[10px] opacity-80">{opt.description}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 1-tap Safety Block & Report */}
              <button
                type="button"
                onClick={blockAndReportInCall}
                title="End call, report & block user"
                className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/35"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Report &amp; Block</span>
              </button>
            </div>
          </div>

          {lowBalanceWarning && (
            <div className="mx-auto mt-1 inline-flex items-center gap-2 rounded-full bg-amber-500/90 px-4 py-1.5 text-xs font-semibold text-slate-950 shadow">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{lowBalanceWarning}</span>
            </div>
          )}

          {mediaWarning && (
            <div className="mx-auto mt-2 max-w-md rounded-2xl bg-rose-500/90 px-4 py-2 text-center text-xs font-medium text-white shadow">
              {mediaWarning}
            </div>
          )}

          {/* Video Stage */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`h-full w-full object-cover ${
                remoteHasVideo ? "block" : "hidden"
              }`}
            />

            {!remoteHasVideo && (
              <div className="flex flex-col items-center gap-3 text-center">
                {activeCall.otherPhoto ? (
                  <img
                    src={activeCall.otherPhoto}
                    alt={activeCall.otherName}
                    className="h-32 w-32 rounded-full object-cover ring-4 ring-pink-500/40"
                  />
                ) : (
                  <div className="flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-4xl font-bold text-white ring-4 ring-pink-500/40">
                    {activeCall.otherName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <p className="text-sm text-slate-300">
                  {activeCall.phase === "RINGING"
                    ? `Calling ${activeCall.otherName}…`
                    : activeCall.phase === "CONNECTING"
                      ? "Joining encrypted call…"
                      : "Voice connected"}
                </p>
              </div>
            )}

            {/* Local Picture-in-Picture Preview */}
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`absolute bottom-4 right-4 h-36 w-24 rounded-2xl border-2 border-white/30 bg-slate-900 object-cover shadow-xl sm:h-44 sm:w-32 ${
                camEnabled && activeCall.phase === "CONNECTED" ? "block" : "hidden"
              }`}
            />
          </div>

          {/* Bottom Controls */}
          <div className="flex items-center justify-center gap-5 bg-gradient-to-t from-black/80 to-transparent px-4 py-6">
            <button
              type="button"
              onClick={toggleMic}
              aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
              className={`flex h-14 w-14 items-center justify-center rounded-full transition ${
                micMuted
                  ? "bg-white text-slate-900"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {micMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
            </button>

            <button
              type="button"
              onClick={toggleCam}
              aria-label={camEnabled ? "Turn camera off" : "Turn camera on"}
              className={`flex h-14 w-14 items-center justify-center rounded-full transition ${
                !camEnabled
                  ? "bg-white text-slate-900"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {camEnabled ? (
                <Video className="h-6 w-6" />
              ) : (
                <VideoOff className="h-6 w-6" />
              )}
            </button>

            <button
              type="button"
              onClick={endActiveCall}
              aria-label="End call"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition hover:bg-red-700"
            >
              <PhoneOff className="h-7 w-7" />
            </button>
          </div>
        </div>
      )}

      {/* Call Error / Insufficient Coins Notice Modal */}
      {noticeModal && (
        <div
          onClick={() => setNoticeModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
          >
            {noticeModal.showWalletLink && (
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
                <Coins className="h-6 w-6" />
              </div>
            )}
            <h3 className="text-lg font-bold text-slate-900">
              {noticeModal.title}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">{noticeModal.body}</p>
            <div className="mt-5 space-y-2">
              {noticeModal.showWalletLink && (
                <Link
                  href="/wallet"
                  onClick={() => setNoticeModal(null)}
                  className="block w-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm hover:from-pink-600 hover:to-rose-600"
                >
                  Open Wallet / Upgrade
                </Link>
              )}
              <button
                type="button"
                onClick={() => setNoticeModal(null)}
                className="block w-full rounded-full border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </CallContext.Provider>
  )
}

export function useCall() {
  return useContext(CallContext)
}
