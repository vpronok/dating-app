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
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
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

function shortQualityLabel(q: VideoCallQuality) {
  if (q === "DATA_SAVER") return "360p"
  if (q === "STANDARD") return "480p"
  if (q === "HD") return "720p"
  return "Audio"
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
  const [videoFitContain, setVideoFitContain] = useState(true)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [lowBalanceWarning, setLowBalanceWarning] = useState<string | null>(null)
  const [mediaWarning, setMediaWarning] = useState<string | null>(null)
  const [partnerStatusBanner, setPartnerStatusBanner] = useState<string | null>(null)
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
  const peerDisconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    activeCallRef.current = activeCall
  }, [activeCall])

  useEffect(() => {
    qualityRef.current = quality
  }, [quality])

  const clearPeerDisconnectTimer = useCallback(() => {
    if (peerDisconnectTimerRef.current) {
      clearTimeout(peerDisconnectTimerRef.current)
      peerDisconnectTimerRef.current = null
    }
  }, [])

  const cleanupRoom = useCallback(() => {
    clearPeerDisconnectTimer()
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
    setPartnerStatusBanner(null)
    setElapsedSec(0)
  }, [clearPeerDisconnectTimer])

  // Notify server cleanly if user closes browser tab during a call
  useEffect(() => {
    function handleUnload() {
      const cur = activeCallRef.current
      if (!cur || !socket) return
      if (cur.phase === "RINGING" && cur.role === "CALLER") {
        socket.emit("call:cancel", { callId: cur.callId })
      } else {
        socket.emit("call:end", { callId: cur.callId, reason: "PARTNER_DISCONNECTED" })
      }
    }
    window.addEventListener("beforeunload", handleUnload)
    window.addEventListener("pagehide", handleUnload)
    return () => {
      window.removeEventListener("beforeunload", handleUnload)
      window.removeEventListener("pagehide", handleUnload)
    }
  }, [socket])

  // Re-attach local camera track to PiP video element whenever camEnabled / phase updates
  useEffect(() => {
    if (!camEnabled) return
    const r = roomRef.current
    const el = localVideoRef.current
    if (!r || !el) return
    const pub = r.localParticipant.getTrackPublication(Track.Source.Camera)
    if (pub?.track) {
      pub.track.attach(el)
    }
  }, [camEnabled, activeCall?.phase])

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
          setMediaWarning("Camera unavailable or blocked — continuing with voice.")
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
      try {
        await room.localParticipant.setCameraEnabled(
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
        setCamEnabled(true)
        const localPub = room.localParticipant.getTrackPublication(Track.Source.Camera)
        if (localPub?.track && localVideoRef.current) {
          localPub.track.attach(localVideoRef.current)
        }
      } catch {
        setCamEnabled(false)
        setMediaWarning("Camera unavailable or blocked by browser permissions.")
      }
    },
    []
  )

  const syncRemoteTracks = useCallback((room: Room) => {
    let foundVideo = false
    room.remoteParticipants.forEach((participant) => {
      participant.trackPublications.forEach((pub) => {
        if (!pub.track) return
        if (pub.track.kind === Track.Kind.Video) {
          if (!pub.isMuted && remoteVideoRef.current) {
            pub.track.attach(remoteVideoRef.current)
            foundVideo = true
          }
        } else if (pub.track.kind === Track.Kind.Audio && remoteAudioRef.current) {
          pub.track.attach(remoteAudioRef.current)
        }
      })
    })
    setRemoteHasVideo(foundVideo)
  }, [])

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
          syncRemoteTracks(room)
        })

        room.on(RoomEvent.TrackMuted, () => {
          syncRemoteTracks(room)
        })

        room.on(RoomEvent.TrackUnmuted, () => {
          syncRemoteTracks(room)
        })

        room.on(RoomEvent.LocalTrackPublished, (pub) => {
          if (pub.source === Track.Source.Camera && pub.track && localVideoRef.current) {
            pub.track.attach(localVideoRef.current)
          }
        })

        room.on(RoomEvent.ParticipantConnected, () => {
          clearPeerDisconnectTimer()
          setPartnerStatusBanner(null)
        })

        // Auto-end if the remote app crashes, closes, or drops out of LiveKit
        room.on(RoomEvent.ParticipantDisconnected, () => {
          setRemoteHasVideo(false)
          if (room.remoteParticipants.size === 0) {
            setPartnerStatusBanner(`${call.otherName} disconnected — ending call…`)
            clearPeerDisconnectTimer()
            peerDisconnectTimerRef.current = setTimeout(() => {
              const current = activeCallRef.current
              if (!current || current.callId !== call.callId) return
              if (room.remoteParticipants.size === 0) {
                socket?.emit("call:end", {
                  callId: call.callId,
                  reason: "PARTNER_DISCONNECTED",
                })
                cleanupRoom()
                setActiveCall(null)
                setNoticeModal({
                  title: "Call ended",
                  body: `${call.otherName} left the call or lost connection.`,
                })
              }
            }, 4000)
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
              ? "Microphone blocked — allow mic in your browser's address bar and click Unmute."
              : "No working microphone found — you can still listen."
          )
        }

        const shouldEnableCam = wantVideo && initialQuality !== "AUDIO_ONLY"
        await applyVideoQuality(room, initialQuality, shouldEnableCam)
        syncRemoteTracks(room)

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
    [applyVideoQuality, cleanupRoom, clearPeerDisconnectTimer, socket, syncRemoteTracks]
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
      } else if (payload.reason === "PARTNER_DISCONNECTED") {
        setNoticeModal({
          title: "Call ended",
          body: `${cur.otherName} disconnected from the call.`,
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

      // Trigger browser mic/camera permission prompt inside the direct click gesture
      await primeMediaPermission(input.mode === "VIDEO")

      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        setNoticeModal({
          title: "Call server did not respond",
          body: "Please try again in a moment.",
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
            isPremium: true,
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
        "Microphone is still blocked. Allow mic access in your browser's address bar and OS settings."
      )
    }
  }, [micMuted])

  const toggleCam = useCallback(async () => {
    const r = roomRef.current
    if (!r) return
    const nextEnabled = !camEnabled
    const q =
      qualityRef.current === "AUDIO_ONLY" && nextEnabled
        ? "DATA_SAVER"
        : qualityRef.current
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

      {/* Incoming Call Modal (Modern Glass Card, Explicit Consent) */}
      {incoming && !activeCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/15 bg-slate-900/95 p-7 text-center text-white shadow-2xl">
            <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-64 -translate-x-1/2 rounded-full bg-pink-500/25 blur-3xl" />

            <div className="relative mx-auto mb-5 inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-500/15 px-3.5 py-1 text-xs font-semibold text-pink-300">
              <PhoneIncoming className="h-3.5 w-3.5 animate-pulse" />
              <span>
                Incoming {incoming.mode === "VIDEO" ? "Video" : "Voice"} Call
              </span>
            </div>

            <div className="relative my-5 flex items-center justify-center">
              <span className="absolute h-32 w-32 animate-ping rounded-full bg-pink-500/20" />
              <span className="absolute h-28 w-28 rounded-full bg-pink-500/25 blur-md" />
              {incoming.caller.photo ? (
                <img
                  src={incoming.caller.photo}
                  alt={incoming.caller.displayName}
                  className="relative h-24 w-24 rounded-full object-cover ring-2 ring-white/30 shadow-xl"
                />
              ) : (
                <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-600 text-3xl font-bold text-white ring-2 ring-white/30 shadow-xl">
                  {incoming.caller.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-1.5">
              <h3 className="text-2xl font-bold tracking-tight text-white">
                {incoming.caller.displayName}
              </h3>
              {incoming.caller.isVerified && (
                <BadgeCheck className="h-5 w-5 fill-sky-500 text-white" />
              )}
            </div>

            <p className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-[11px] text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Private live call · Not recorded · Free to answer
            </p>

            <div className="mt-8 flex items-center justify-center gap-5">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={declineIncoming}
                  aria-label="Decline call"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/30 transition hover:scale-105 hover:bg-red-500"
                >
                  <PhoneOff className="h-6 w-6" />
                </button>
                <span className="text-xs font-medium text-slate-400">Decline</span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => acceptIncoming(false)}
                  aria-label="Accept audio call"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 transition hover:scale-105 hover:bg-emerald-500"
                >
                  <Phone className="h-6 w-6" />
                </button>
                <span className="text-xs font-medium text-slate-400">Audio</span>
              </div>

              {incoming.mode === "VIDEO" && (
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => acceptIncoming(true)}
                    aria-label="Accept video call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-lg shadow-pink-500/30 transition hover:scale-105 hover:from-pink-400 hover:to-rose-500"
                  >
                    <Video className="h-6 w-6" />
                  </button>
                  <span className="text-xs font-medium text-slate-400">Video</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active / Ringing Call Fullscreen Stage (Google Meet / Zoom Modern UI) */}
      {activeCall && (
        <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0A0D14] text-white select-none">
          {/* Subtle Ambient Glow */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-pink-600/10 blur-3xl" />
            <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-indigo-600/10 blur-3xl" />
          </div>

          {/* Floating Top HUD */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-5">
            {/* Left Identity + Timer + Privacy Glass Pill */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-slate-900/70 px-3.5 py-2 shadow-lg backdrop-blur-xl">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  activeCall.phase === "CONNECTED"
                    ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                    : "animate-pulse bg-amber-400"
                }`}
              />
              <span className="max-w-[140px] truncate text-sm font-semibold text-white sm:max-w-[220px]">
                {activeCall.otherName}
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-xs tabular-nums text-slate-200">
                {activeCall.phase === "RINGING"
                  ? "Ringing…"
                  : activeCall.phase === "CONNECTING"
                    ? "Connecting…"
                    : formatTimer(elapsedSec)}
              </span>
              <span className="hidden items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" />
                Not recorded
              </span>
              {activeCall.role === "CALLER" && (
                <span className="hidden items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 md:inline-flex">
                  <Coins className="h-3 w-3 text-amber-400" />
                  {activeCall.isPremium
                    ? "Premium (Free)"
                    : `${activeCall.coinsPerMinute}c/min${
                        activeCall.coinBalance !== null
                          ? ` · ${activeCall.coinBalance} left`
                          : ""
                      }`}
                </span>
              )}
            </div>

            {/* Right Quality + Safety Controls */}
            <div className="pointer-events-auto flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowQualityMenu((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-900/75 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-xl transition hover:bg-slate-800/90"
                >
                  <Sliders className="h-3.5 w-3.5 text-pink-400" />
                  <span>{shortQualityLabel(quality)}</span>
                </button>
                {showQualityMenu && (
                  <div className="absolute right-0 top-11 z-30 w-64 rounded-2xl border border-white/15 bg-slate-900/95 p-2 shadow-2xl backdrop-blur-xl">
                    <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Video Data Quality
                    </div>
                    {VIDEO_CALL_QUALITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => changeQualityInCall(opt.value)}
                        className={`mt-1 block w-full rounded-xl px-3 py-2 text-left text-xs transition ${
                          quality === opt.value
                            ? "bg-pink-500 text-white shadow-sm"
                            : "text-slate-200 hover:bg-white/10"
                        }`}
                      >
                        <div className="font-semibold">{opt.label}</div>
                        <div className="mt-0.5 text-[10px] opacity-80">
                          {opt.description}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={blockAndReportInCall}
                title="End call, report & block user"
                className="inline-flex items-center gap-1.5 rounded-full border border-red-400/25 bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-red-200 shadow-lg backdrop-blur-xl transition hover:bg-red-500/30"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Report &amp; Block</span>
              </button>
            </div>
          </div>

          {/* Inline Alerts Stack */}
          {(lowBalanceWarning || mediaWarning || partnerStatusBanner) && (
            <div className="pointer-events-none absolute inset-x-0 top-16 z-20 flex flex-col items-center gap-2 px-4 sm:top-20">
              {partnerStatusBanner && (
                <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-900/90 px-4 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-xl">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-400" />
                  <span>{partnerStatusBanner}</span>
                </div>
              )}
              {lowBalanceWarning && (
                <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-950 shadow-xl">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>{lowBalanceWarning}</span>
                </div>
              )}
              {mediaWarning && (
                <div className="pointer-events-auto max-w-md rounded-2xl border border-rose-400/30 bg-rose-600/90 px-4 py-2 text-center text-xs font-medium text-white shadow-xl backdrop-blur-md">
                  {mediaWarning}
                </div>
              )}
            </div>
          )}

          {/* Main Video / Voice Stage */}
          <div className="relative flex flex-1 items-center justify-center p-2 pb-24 pt-16 sm:p-5 sm:pb-28 sm:pt-20">
            <div className="relative flex h-full w-full max-w-6xl items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-slate-950/80 shadow-2xl">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`h-full w-full ${
                  videoFitContain ? "object-contain" : "object-cover"
                } ${remoteHasVideo ? "block" : "hidden"}`}
              />

              {!remoteHasVideo && (
                <div className="flex flex-col items-center px-6 text-center">
                  <div className="relative mb-6 flex items-center justify-center">
                    <span className="absolute h-44 w-44 animate-ping rounded-full bg-pink-500/10 [animation-duration:2.6s]" />
                    <span className="absolute h-36 w-36 rounded-full bg-pink-500/20 blur-xl" />
                    {activeCall.otherPhoto ? (
                      <img
                        src={activeCall.otherPhoto}
                        alt={activeCall.otherName}
                        className="relative h-32 w-32 rounded-full object-cover ring-2 ring-white/25 shadow-2xl sm:h-36 sm:w-36"
                      />
                    ) : (
                      <div className="relative flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-600 text-5xl font-bold text-white ring-2 ring-white/25 shadow-2xl sm:h-36 sm:w-36">
                        {activeCall.otherName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {activeCall.otherName}
                  </h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {activeCall.phase === "RINGING"
                      ? `Calling ${activeCall.otherName}…`
                      : activeCall.phase === "CONNECTING"
                        ? "Establishing encrypted live connection…"
                        : "Voice call connected · Camera off"}
                  </p>
                  <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-[11px] text-slate-400 sm:hidden">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Private · Not recorded
                  </p>
                </div>
              )}

              {/* Local Picture-in-Picture Camera Tile */}
              {camEnabled && activeCall.phase === "CONNECTED" && (
                <div className="absolute bottom-3 right-3 z-10 h-36 w-24 overflow-hidden rounded-2xl border border-white/20 bg-slate-900 shadow-2xl sm:bottom-4 sm:right-4 sm:h-32 sm:w-48">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full -scale-x-100 object-cover"
                  />
                  <div className="absolute bottom-1.5 left-2 flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                    <span>You</span>
                    {micMuted && <MicOff className="h-2.5 w-2.5 text-red-400" />}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Floating Google Meet / Zoom Style Bottom Control Dock */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-5 sm:pb-7">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/15 bg-slate-900/85 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl sm:gap-3.5 sm:px-5">
              <button
                type="button"
                onClick={toggleMic}
                aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                title={micMuted ? "Unmute microphone" : "Mute microphone"}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  micMuted
                    ? "bg-red-500/20 text-red-300 ring-1 ring-red-400/50 hover:bg-red-500/30"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              <button
                type="button"
                onClick={toggleCam}
                aria-label={camEnabled ? "Turn camera off" : "Turn camera on"}
                title={camEnabled ? "Turn camera off" : "Turn camera on"}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  !camEnabled
                    ? "bg-red-500/20 text-red-300 ring-1 ring-red-400/50 hover:bg-red-500/30"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {camEnabled ? (
                  <Video className="h-5 w-5" />
                ) : (
                  <VideoOff className="h-5 w-5" />
                )}
              </button>

              {remoteHasVideo && (
                <button
                  type="button"
                  onClick={() => setVideoFitContain((v) => !v)}
                  aria-label={videoFitContain ? "Fill screen" : "Fit video"}
                  title={videoFitContain ? "Fill screen" : "Fit entire video"}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                >
                  {videoFitContain ? (
                    <Maximize2 className="h-5 w-5" />
                  ) : (
                    <Minimize2 className="h-5 w-5" />
                  )}
                </button>
              )}

              <div className="mx-0.5 h-7 w-px bg-white/15" />

              <button
                type="button"
                onClick={endActiveCall}
                aria-label="End call"
                title="End call"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-red-600 px-6 text-sm font-semibold text-white shadow-lg shadow-red-600/35 transition hover:bg-red-500"
              >
                <PhoneOff className="h-5 w-5" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Call Notice / Paywall Dialog */}
      {noticeModal && (
        <div
          onClick={() => setNoticeModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900">{noticeModal.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {noticeModal.body}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoticeModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              {noticeModal.showWalletLink && (
                <Link
                  href="/wallet"
                  onClick={() => setNoticeModal(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-4 py-2 text-sm font-semibold text-white hover:from-pink-600 hover:to-rose-600"
                >
                  <Coins className="h-4 w-4" />
                  Top Up Wallet
                </Link>
              )}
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
