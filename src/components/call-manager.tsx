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
import {
  createLocalVideoTrack,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  VideoQuality,
} from "livekit-client"
import {
  AlertTriangle,
  BadgeCheck,
  Coins,
  Columns2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneIncoming,
  PhoneOff,
  PictureInPicture2,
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
  if (q === "DATA_SAVER") return "240p"
  if (q === "STANDARD") return "480p"
  if (q === "HD") return "720p"
  return "Audio"
}

function formatResLabel(w: number, h: number) {
  if (!w || !h) return null
  return `${w}×${h}`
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
  const [switchingQuality, setSwitchingQuality] = useState(false)
  const [showQualityMenu, setShowQualityMenu] = useState(false)
  const [showSafetyConfirm, setShowSafetyConfirm] = useState(false)
  const [micMuted, setMicMuted] = useState(false)
  const [camEnabled, setCamEnabled] = useState(true)
  const [remoteHasVideo, setRemoteHasVideo] = useState(false)
  const [remoteRes, setRemoteRes] = useState<string | null>(null)
  const [localRes, setLocalRes] = useState<string | null>(null)
  const [layoutMode, setLayoutMode] = useState<"grid" | "spotlight">("spotlight")
  const [videoFitContain, setVideoFitContain] = useState(false)
  const [localSpeaking, setLocalSpeaking] = useState(false)
  const [remoteSpeaking, setRemoteSpeaking] = useState(false)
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
  const audioCtxRef = useRef<AudioContext | null>(null)
  const browserNotifRef = useRef<Notification | null>(null)

  // Unlock Web Audio & politely ask Browser Notification permission on first user interaction
  useEffect(() => {
    function unlockAudioAndNotify() {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        if (AudioCtx) {
          if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx()
          }
          if (audioCtxRef.current.state === "suspended") {
            audioCtxRef.current.resume().catch(() => {})
          }
        }
      } catch {
        // ignore audio context restrictions
      }
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "default"
      ) {
        Notification.requestPermission().catch(() => {})
      }
    }

    window.addEventListener("pointerdown", unlockAudioAndNotify, { once: true })
    window.addEventListener("keydown", unlockAudioAndNotify, { once: true })
    return () => {
      window.removeEventListener("pointerdown", unlockAudioAndNotify)
      window.removeEventListener("keydown", unlockAudioAndNotify)
    }
  }, [])

  // Play pleasant synthesized incoming ringtone + Browser Notification + flashing tab title while ringing
  useEffect(() => {
    if (!incoming || activeCall) {
      if (browserNotifRef.current) {
        browserNotifRef.current.close()
        browserNotifRef.current = null
      }
      return
    }

    const playChimeBurst = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        if (!AudioCtx) return
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx()
        }
        const ctx = audioCtxRef.current
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {})
        }
        const now = ctx.currentTime
        const notes = [
          { start: 0, dur: 0.35, f1: 523.25, f2: 659.25 },
          { start: 0.45, dur: 0.45, f1: 587.33, f2: 783.99 },
        ]
        for (const n of notes) {
          const osc1 = ctx.createOscillator()
          const osc2 = ctx.createOscillator()
          const gain = ctx.createGain()
          osc1.type = "sine"
          osc2.type = "sine"
          osc1.frequency.setValueAtTime(n.f1, now + n.start)
          osc2.frequency.setValueAtTime(n.f2, now + n.start)
          gain.gain.setValueAtTime(0.001, now + n.start)
          gain.gain.exponentialRampToValueAtTime(0.14, now + n.start + 0.04)
          gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur)
          osc1.connect(gain)
          osc2.connect(gain)
          gain.connect(ctx.destination)
          osc1.start(now + n.start)
          osc2.start(now + n.start)
          osc1.stop(now + n.start + n.dur + 0.02)
          osc2.stop(now + n.start + n.dur + 0.02)
        }
      } catch {
        // ignore if audio blocked
      }
    }

    playChimeBurst()
    const ringInterval = setInterval(playChimeBurst, 2200)

    // Flash browser tab title so user notices even in another tab
    const origTitle = document.title
    const callLabel = incoming.mode === "VIDEO" ? "Video call" : "Voice call"
    let flash = true
    document.title = `Incoming ${callLabel} · ${incoming.caller.displayName}`
    const titleInterval = setInterval(() => {
      flash = !flash
      document.title = flash
        ? `Incoming ${callLabel} · ${incoming.caller.displayName}`
        : origTitle
    }, 1000)

    // Native browser desktop notification (especially helpful when tab is in background)
    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      try {
        const notif = new Notification(`Incoming ${callLabel} · SparkLovo`, {
          body: `${incoming.caller.displayName} is calling you…`,
          tag: `spark-call-${incoming.callId}`,
          requireInteraction: true,
        })
        notif.onclick = () => {
          window.focus()
          notif.close()
        }
        browserNotifRef.current = notif
      } catch {
        // ignore notification API errors
      }
    }

    return () => {
      clearInterval(ringInterval)
      clearInterval(titleInterval)
      document.title = origTitle
      if (browserNotifRef.current) {
        browserNotifRef.current.close()
        browserNotifRef.current = null
      }
    }
  }, [incoming, activeCall])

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
    setRemoteRes(null)
    setLocalRes(null)
    setLocalSpeaking(false)
    setRemoteSpeaking(false)
    setMicMuted(false)
    setShowQualityMenu(false)
    setShowSafetyConfirm(false)
    setSwitchingQuality(false)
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

  // Keep local & remote video elements cleanly attached across layout switches
  useEffect(() => {
    const r = roomRef.current
    if (!r) return
    if (camEnabled && localVideoRef.current) {
      const localPub = r.localParticipant.getTrackPublication(Track.Source.Camera)
      if (localPub?.track) {
        localPub.track.attach(localVideoRef.current)
      }
    }
    if (remoteVideoRef.current) {
      r.remoteParticipants.forEach((participant) => {
        participant.trackPublications.forEach((pub) => {
          if (pub.track && pub.track.kind === Track.Kind.Video && !pub.isMuted && remoteVideoRef.current) {
            pub.track.attach(remoteVideoRef.current)
          }
        })
      })
    }
  }, [camEnabled, layoutMode, activeCall?.phase, remoteHasVideo])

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

  // Lock page scrolling completely while in an active call
  useEffect(() => {
    if (!activeCall) return
    const prevHtml = document.documentElement.style.overflow
    const prevBody = document.body.style.overflow
    document.documentElement.style.overflow = "hidden"
    document.body.style.overflow = "hidden"
    return () => {
      document.documentElement.style.overflow = prevHtml
      document.body.style.overflow = prevBody
    }
  }, [activeCall])

  // Apply chosen quality to INCOMING remote video subscriptions
  const applyRemoteReceiveQuality = useCallback(
    (room: Room, nextQuality: VideoCallQuality) => {
      const preset = getPreset(nextQuality)
      room.remoteParticipants.forEach((participant) => {
        participant.trackPublications.forEach((pub) => {
          if (!(pub instanceof RemoteTrackPublication)) return
          if (pub.kind !== Track.Kind.Video) return
          if (nextQuality === "AUDIO_ONLY") {
            pub.setEnabled(false)
          } else {
            pub.setEnabled(true)
            const lkQuality =
              nextQuality === "DATA_SAVER"
                ? VideoQuality.LOW
                : nextQuality === "STANDARD"
                  ? VideoQuality.MEDIUM
                  : VideoQuality.HIGH
            pub.setVideoQuality(lkQuality)
            if (preset.width > 0 && preset.height > 0) {
              pub.setVideoDimensions({ width: preset.width, height: preset.height })
            }
          }
        })
      })
      if (nextQuality === "AUDIO_ONLY") {
        setRemoteHasVideo(false)
        setRemoteRes(null)
      }
    },
    []
  )

  const syncRemoteTracks = useCallback((room: Room) => {
    if (qualityRef.current === "AUDIO_ONLY") {
      setRemoteHasVideo(false)
      setRemoteRes(null)
      return
    }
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
    if (!foundVideo) setRemoteRes(null)
  }, [])

  // Apply chosen quality to BOTH outgoing camera (real unpublish + create + publish!) and incoming remote tracks
  const applyVideoQuality = useCallback(
    async (room: Room, nextQuality: VideoCallQuality, wantVideo: boolean) => {
      setQuality(nextQuality)
      qualityRef.current = nextQuality
      applyRemoteReceiveQuality(room, nextQuality)

      const existingPub = room.localParticipant.getTrackPublication(Track.Source.Camera)

      if (!wantVideo || nextQuality === "AUDIO_ONLY") {
        if (existingPub?.track) {
          await room.localParticipant.unpublishTrack(existingPub.track, true).catch(() => {})
        } else {
          await room.localParticipant.setCameraEnabled(false).catch(() => {})
        }
        setCamEnabled(false)
        setLocalRes(null)
        return
      }

      const preset = getPreset(nextQuality)
      setSwitchingQuality(true)
      try {
        // Explicitly unpublish & stop the old camera track so the browser genuinely
        // reopens the camera and WebRTC encoder at the new resolution & bitrate!
        if (existingPub?.track) {
          await room.localParticipant.unpublishTrack(existingPub.track, true).catch(() => {})
          await new Promise((r) => setTimeout(r, 150))
        }

        const newTrack = await createLocalVideoTrack({
          resolution: {
            width: preset.width,
            height: preset.height,
            frameRate: preset.frameRate,
          },
        })

        const useSimulcast = nextQuality !== "DATA_SAVER"
        const simulcastLayers =
          nextQuality === "HD"
            ? [VideoPresets.h180, VideoPresets.h360, VideoPresets.h540]
            : nextQuality === "STANDARD"
              ? [VideoPresets.h180, VideoPresets.h360]
              : []

        await room.localParticipant.publishTrack(newTrack, {
          source: Track.Source.Camera,
          simulcast: useSimulcast,
          videoSimulcastLayers: simulcastLayers,
          videoEncoding: {
            maxBitrate: preset.maxBitrate,
            maxFramerate: preset.frameRate,
          },
        })

        setCamEnabled(true)
        setMediaWarning(null)

        if (localVideoRef.current) {
          newTrack.attach(localVideoRef.current)
        }
        syncRemoteTracks(room)
      } catch (err) {
        console.warn("Camera publish failed:", err)
        setCamEnabled(false)
        setLocalRes(null)
        setMediaWarning("Camera unavailable or blocked by browser permissions.")
      } finally {
        setSwitchingQuality(false)
      }
    },
    [applyRemoteReceiveQuality, syncRemoteTracks]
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
        qualityRef.current = initialQuality

        // Disable adaptiveStream so manual quality selections (360p/480p/720p/Audio) are 100% honored!
        const room = new Room({
          adaptiveStream: false,
          dynacast: true,
        })
        roomRef.current = room

        room.on(RoomEvent.TrackSubscribed, (track, pub) => {
          if (track.kind === Track.Kind.Video) {
            if (qualityRef.current === "AUDIO_ONLY") {
              if (pub instanceof RemoteTrackPublication) pub.setEnabled(false)
              return
            }
            applyRemoteReceiveQuality(room, qualityRef.current)
            if (remoteVideoRef.current) {
              track.attach(remoteVideoRef.current)
              setRemoteHasVideo(true)
            }
          } else if (track.kind === Track.Kind.Audio && remoteAudioRef.current) {
            track.attach(remoteAudioRef.current)
          }
        })

        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach()
          syncRemoteTracks(room)
        })

        room.on(RoomEvent.TrackMuted, () => syncRemoteTracks(room))
        room.on(RoomEvent.TrackUnmuted, () => syncRemoteTracks(room))

        room.on(RoomEvent.LocalTrackPublished, (pub) => {
          if (pub.source === Track.Source.Camera && pub.track && localVideoRef.current) {
            pub.track.attach(localVideoRef.current)
          }
        })

        room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          const localId = room.localParticipant.identity
          setLocalSpeaking(speakers.some((s) => s.identity === localId))
          setRemoteSpeaking(speakers.some((s) => s.identity !== localId))
        })

        room.on(RoomEvent.ParticipantConnected, () => {
          clearPeerDisconnectTimer()
          setPartnerStatusBanner(null)
        })

        room.on(RoomEvent.ParticipantDisconnected, () => {
          setRemoteHasVideo(false)
          setRemoteRes(null)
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
          setRemoteRes(null)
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
        applyRemoteReceiveQuality(room, initialQuality)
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
    [
      applyRemoteReceiveQuality,
      applyVideoQuality,
      cleanupRoom,
      clearPeerDisconnectTimer,
      socket,
      syncRemoteTracks,
    ]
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

    const syncPending = () => {
      if (socket.connected) socket.emit("call:sync")
    }
    const onVis = () => {
      if (!document.hidden) syncPending()
    }
    socket.on("connect", syncPending)
    window.addEventListener("focus", syncPending)
    document.addEventListener("visibilitychange", onVis)
    syncPending()

    return () => {
      socket.off("call:incoming", onIncoming)
      socket.off("call:accepted", onAccepted)
      socket.off("call:billing", onBilling)
      socket.off("call:low-balance", onLowBalance)
      socket.off("call:ended", onEnded)
      socket.off("connect", syncPending)
      window.removeEventListener("focus", syncPending)
      document.removeEventListener("visibilitychange", onVis)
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

  const confirmBlockAndReport = useCallback(async () => {
    const cur = activeCallRef.current
    setShowSafetyConfirm(false)
    if (!cur) return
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
    if (!r || switchingQuality) return
    const nextEnabled = !camEnabled
    const q =
      qualityRef.current === "AUDIO_ONLY" && nextEnabled
        ? "DATA_SAVER"
        : qualityRef.current
    await applyVideoQuality(r, q, nextEnabled)
  }, [applyVideoQuality, camEnabled, switchingQuality])

  const changeQualityInCall = useCallback(
    async (nextQuality: VideoCallQuality) => {
      setShowQualityMenu(false)
      if (switchingQuality) return
      const r = roomRef.current
      if (r) {
        const wantVideo =
          nextQuality !== "AUDIO_ONLY" &&
          (camEnabled || qualityRef.current === "AUDIO_ONLY")
        await applyVideoQuality(r, nextQuality, wantVideo)
      } else {
        setQuality(nextQuality)
        qualityRef.current = nextQuality
      }
    },
    [applyVideoQuality, camEnabled, switchingQuality]
  )

  const value = useMemo(
    () => ({ startCall, inCall: Boolean(activeCall || incoming) }),
    [startCall, activeCall, incoming]
  )

  const showSplitGrid =
    layoutMode === "grid" && activeCall?.phase === "CONNECTED"

  return (
    <CallContext.Provider value={value}>
      {children}

      {/* Hidden audio element for remote voice */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Incoming Call Modal */}
      {incoming && !activeCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-[#202124] p-7 text-center text-white shadow-2xl">
            <div className="mx-auto mb-5 inline-flex items-center gap-1.5 rounded-full bg-pink-500/15 px-3.5 py-1 text-xs font-semibold text-pink-300">
              <PhoneIncoming className="h-3.5 w-3.5 animate-pulse" />
              <span>
                Incoming {incoming.mode === "VIDEO" ? "Video" : "Voice"} Call
              </span>
            </div>

            <div className="relative my-5 flex items-center justify-center">
              <span className="absolute h-32 w-32 animate-ping rounded-full bg-pink-500/20" />
              {incoming.caller.photo ? (
                <img
                  src={incoming.caller.photo}
                  alt={incoming.caller.displayName}
                  className="relative h-24 w-24 rounded-full object-cover ring-2 ring-white/25 shadow-xl"
                />
              ) : (
                <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-600 text-3xl font-bold text-white ring-2 ring-white/25 shadow-xl">
                  {incoming.caller.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-1.5">
              <h3 className="text-2xl font-semibold tracking-tight text-white">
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
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EA4335] text-white shadow-lg transition hover:bg-[#D93025]"
                >
                  <PhoneOff className="h-6 w-6" />
                </button>
                <span className="text-xs text-slate-400">Decline</span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => acceptIncoming(false)}
                  aria-label="Accept audio call"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition hover:bg-emerald-500"
                >
                  <Phone className="h-6 w-6" />
                </button>
                <span className="text-xs text-slate-400">Audio</span>
              </div>

              {incoming.mode === "VIDEO" && (
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => acceptIncoming(true)}
                    aria-label="Accept video call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-pink-600 text-white shadow-lg transition hover:bg-pink-500"
                  >
                    <Video className="h-6 w-6" />
                  </button>
                  <span className="text-xs text-slate-400">Video</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active / Ringing Call Fullscreen — Locked 100% Inside One Browser Viewport (Zero Scroll) */}
      {activeCall && (
        <div className="fixed inset-0 z-[100] flex h-screen max-h-dvh w-screen flex-col overflow-hidden bg-[#202124] text-white select-none">
          {/* Minimal 48px Header Strip */}
          <header className="flex h-12 shrink-0 items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-2.5 text-xs text-[#BDC1C6]">
              <span className="font-semibold tracking-tight text-white">
                SparkLovo
              </span>
              <span className="text-white/20">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Not recorded</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {activeCall.role === "CALLER" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-medium text-[#E8EAED]">
                  <Coins className="h-3 w-3 text-amber-400" />
                  {activeCall.isPremium
                    ? "Premium · Free"
                    : `${activeCall.coinsPerMinute}c/min${
                        activeCall.coinBalance !== null
                          ? ` · ${activeCall.coinBalance} left`
                          : ""
                      }`}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowSafetyConfirm(true)}
                title="End call, report & block"
                className="inline-flex items-center gap-1 rounded-full bg-white/8 px-3 py-1 text-[11px] font-medium text-red-300 transition hover:bg-red-500/25"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Report &amp; Block</span>
              </button>
            </div>
          </header>

          {/* Banners (low balance / mic warning / partner disconnected) */}
          {(partnerStatusBanner || lowBalanceWarning || mediaWarning) && (
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 px-4 pb-2">
              {partnerStatusBanner && (
                <div className="inline-flex items-center gap-2 rounded-full bg-[#3C4043] px-3.5 py-1 text-xs font-medium text-white">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#EA4335]" />
                  <span>{partnerStatusBanner}</span>
                </div>
              )}
              {lowBalanceWarning && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3.5 py-1 text-xs font-semibold text-slate-950">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>{lowBalanceWarning}</span>
                </div>
              )}
              {mediaWarning && (
                <div className="rounded-full bg-[#EA4335]/90 px-3.5 py-1 text-xs font-medium text-white">
                  {mediaWarning}
                </div>
              )}
            </div>
          )}

          {/* Main Video Stage — Strictly Constrained to Remaining Viewport Height */}
          <main className="relative min-h-0 flex-1 overflow-hidden px-3 py-2 sm:px-6 sm:py-3">
            <div
              className={
                showSplitGrid
                  ? "mx-auto grid h-full min-h-0 w-full max-w-7xl grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3 md:grid-cols-2 md:gap-4"
                  : "relative mx-auto h-full min-h-0 w-full max-w-6xl"
              }
            >
              {/* Tile 1: Partner Video / Avatar Tile */}
              <div
                className={`relative flex h-full min-h-0 w-full min-w-0 items-center justify-center overflow-hidden rounded-2xl bg-[#2C2E33] transition-shadow ${
                  remoteSpeaking
                    ? "ring-2 ring-emerald-400"
                    : "ring-1 ring-white/10"
                }`}
              >
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget
                    setRemoteRes(formatResLabel(v.videoWidth, v.videoHeight))
                  }}
                  onResize={(e) => {
                    const v = e.currentTarget
                    setRemoteRes(formatResLabel(v.videoWidth, v.videoHeight))
                  }}
                  className={`absolute inset-0 h-full w-full ${
                    videoFitContain ? "object-contain bg-black" : "object-cover"
                  } ${remoteHasVideo ? "block" : "hidden"}`}
                />

                {!remoteHasVideo && (
                  <div className="flex flex-col items-center px-6 text-center">
                    <div className="relative mb-5 flex items-center justify-center">
                      {activeCall.phase !== "CONNECTED" && (
                        <span className="absolute h-36 w-36 animate-ping rounded-full bg-pink-500/20 [animation-duration:2.2s]" />
                      )}
                      {activeCall.otherPhoto ? (
                        <img
                          src={activeCall.otherPhoto}
                          alt={activeCall.otherName}
                          className="relative h-28 w-28 rounded-full object-cover ring-2 ring-white/15 sm:h-32 sm:w-32"
                        />
                      ) : (
                        <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-600 text-4xl font-semibold text-white sm:h-32 sm:w-32">
                          {activeCall.otherName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="text-xl font-medium text-white">
                      {activeCall.otherName}
                    </div>
                    <p className="mt-1.5 text-sm text-[#9AA0A6]">
                      {activeCall.phase === "RINGING"
                        ? "Ringing…"
                        : activeCall.phase === "CONNECTING"
                          ? "Connecting…"
                          : quality === "AUDIO_ONLY"
                            ? "Audio Only mode"
                            : "Camera is off"}
                    </p>
                  </div>
                )}

                {/* Partner Tile Name & Live Quality Badge */}
                <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-lg bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <span>{activeCall.otherName}</span>
                  {remoteRes && remoteHasVideo && (
                    <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      {remoteRes}
                    </span>
                  )}
                </div>
              </div>

              {/* Tile 2: Local "You" Tile (Equal Side-by-Side Tile in Grid, or Floating PiP in Spotlight) */}
              {activeCall.phase === "CONNECTED" && (
                <div
                  className={
                    showSplitGrid
                      ? `relative hidden h-full min-h-0 w-full min-w-0 items-center justify-center overflow-hidden rounded-2xl bg-[#2C2E33] md:flex ${
                          localSpeaking
                            ? "ring-2 ring-emerald-400"
                            : "ring-1 ring-white/10"
                        }`
                      : `absolute bottom-3 right-3 z-10 flex h-36 w-24 items-center justify-center overflow-hidden rounded-xl bg-[#2C2E33] shadow-2xl sm:bottom-4 sm:right-4 sm:h-36 sm:w-60 ${
                          localSpeaking
                            ? "ring-2 ring-emerald-400"
                            : "ring-1 ring-white/20"
                        }`
                  }
                >
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget
                      setLocalRes(formatResLabel(v.videoWidth, v.videoHeight))
                    }}
                    onResize={(e) => {
                      const v = e.currentTarget
                      setLocalRes(formatResLabel(v.videoWidth, v.videoHeight))
                    }}
                    className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${
                      camEnabled ? "block" : "hidden"
                    }`}
                  />

                  {!camEnabled && (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#3C4043] text-slate-300 sm:h-20 sm:w-20">
                        <VideoOff className="h-6 w-6 sm:h-8 sm:w-8" />
                      </div>
                      <span className="hidden text-xs text-[#9AA0A6] sm:inline">
                        Your camera is off
                      </span>
                    </div>
                  )}

                  <div className="absolute bottom-2.5 left-2.5 z-10 flex items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                    <span>You</span>
                    {micMuted && <MicOff className="h-3 w-3 text-[#EA4335]" />}
                    {localRes && camEnabled && (
                      <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                        {localRes}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </main>

          {/* Authentic Google Meet 3-Column Bottom Toolbar */}
          <footer className="relative flex h-20 shrink-0 items-center justify-between px-4 sm:px-6">
            {/* Left: Call Clock + Partner Name */}
            <div className="hidden min-w-0 items-center gap-3 text-sm text-[#E8EAED] md:flex">
              <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                <span
                  className={`h-2 w-2 rounded-full ${
                    activeCall.phase === "CONNECTED"
                      ? "bg-emerald-400"
                      : "animate-pulse bg-amber-400"
                  }`}
                />
                {activeCall.phase === "CONNECTED"
                  ? formatTimer(elapsedSec)
                  : activeCall.phase === "RINGING"
                    ? "Ringing…"
                    : "Connecting…"}
              </span>
              <span className="text-white/25">|</span>
              <span className="max-w-[180px] truncate font-medium">
                {activeCall.otherName}
              </span>
            </div>

            {/* Center: Tactile Google Meet Controls */}
            <div className="mx-auto flex items-center gap-2.5 sm:gap-3">
              {/* Mic */}
              <button
                type="button"
                onClick={toggleMic}
                aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                title={micMuted ? "Turn on microphone" : "Turn off microphone"}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  micMuted
                    ? "bg-[#EA4335] text-white hover:bg-[#D93025]"
                    : "bg-[#3C4043] text-white hover:bg-[#4A4E52]"
                }`}
              >
                {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              {/* Camera */}
              <button
                type="button"
                disabled={switchingQuality}
                onClick={toggleCam}
                aria-label={camEnabled ? "Turn camera off" : "Turn camera on"}
                title={camEnabled ? "Turn off camera" : "Turn on camera"}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition disabled:opacity-50 ${
                  !camEnabled
                    ? "bg-[#EA4335] text-white hover:bg-[#D93025]"
                    : "bg-[#3C4043] text-white hover:bg-[#4A4E52]"
                }`}
              >
                {camEnabled ? (
                  <Video className="h-5 w-5" />
                ) : (
                  <VideoOff className="h-5 w-5" />
                )}
              </button>

              {/* Video Quality Selector (Upward Popover) */}
              <div className="relative">
                <button
                  type="button"
                  disabled={switchingQuality}
                  onClick={() => setShowQualityMenu((v) => !v)}
                  title="Adjust video & data quality (send & receive)"
                  className="inline-flex h-12 items-center gap-1.5 rounded-full bg-[#3C4043] px-4 text-xs font-semibold text-white transition hover:bg-[#4A4E52] disabled:opacity-50"
                >
                  <Sliders className="h-4 w-4 text-pink-400" />
                  <span>{switchingQuality ? "Switching…" : shortQualityLabel(quality)}</span>
                </button>

                {showQualityMenu && (
                  <div className="absolute bottom-14 left-1/2 z-30 w-68 -translate-x-1/2 rounded-2xl border border-white/10 bg-[#2C2E33] p-2 shadow-2xl">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9AA0A6]">
                      Video Quality (Send &amp; Receive)
                    </div>
                    {VIDEO_CALL_QUALITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => changeQualityInCall(opt.value)}
                        className={`mt-1 block w-full rounded-xl px-3 py-2 text-left text-xs transition ${
                          quality === opt.value
                            ? "bg-pink-600 text-white"
                            : "text-[#E8EAED] hover:bg-white/10"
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

              {/* Grid vs Spotlight Layout Toggle (Desktop) */}
              <button
                type="button"
                onClick={() =>
                  setLayoutMode((m) => (m === "grid" ? "spotlight" : "grid"))
                }
                title={
                  layoutMode === "grid"
                    ? "Switch to Spotlight view"
                    : "Switch to Side-by-Side view"
                }
                className="hidden h-12 w-12 items-center justify-center rounded-full bg-[#3C4043] text-white transition hover:bg-[#4A4E52] md:flex"
              >
                {layoutMode === "grid" ? (
                  <PictureInPicture2 className="h-5 w-5" />
                ) : (
                  <Columns2 className="h-5 w-5" />
                )}
              </button>

              {/* Fit / Fill Toggle */}
              {remoteHasVideo && (
                <button
                  type="button"
                  onClick={() => setVideoFitContain((v) => !v)}
                  title={videoFitContain ? "Crop to fill tile" : "Fit full frame"}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-[#3C4043] text-white transition hover:bg-[#4A4E52]"
                >
                  {videoFitContain ? (
                    <Maximize2 className="h-5 w-5" />
                  ) : (
                    <Minimize2 className="h-5 w-5" />
                  )}
                </button>
              )}

              {/* Google Meet Red End-Call Pill */}
              <button
                type="button"
                onClick={endActiveCall}
                aria-label="Leave call"
                title="Leave call"
                className="ml-1 flex h-12 w-16 items-center justify-center rounded-full bg-[#EA4335] text-white shadow-lg transition hover:bg-[#D93025]"
              >
                <PhoneOff className="h-5 w-5" />
              </button>
            </div>

            {/* Right: Live Resolution Status */}
            <div className="hidden items-center justify-end gap-2 text-xs text-[#9AA0A6] md:flex">
              {activeCall.phase === "CONNECTED" && (
                <span className="rounded-full bg-white/5 px-3 py-1 font-mono text-[11px]">
                  {quality === "AUDIO_ONLY"
                    ? "Audio Only"
                    : `In ${remoteRes ?? "—"} · Out ${localRes ?? "—"}`}
                </span>
              )}
            </div>
          </footer>

          {/* In-App Report & Block Modal (No Browser confirm()) */}
          {showSafetyConfirm && (
            <div
              onClick={() => setShowSafetyConfirm(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#2C2E33] p-6 text-white shadow-2xl"
              >
                <h3 className="text-lg font-semibold">
                  End call, report &amp; block {activeCall.otherName}?
                </h3>
                <p className="mt-2 text-sm text-[#BDC1C6]">
                  This immediately ends the call, submits a safety report, and
                  blocks them from contacting you again.
                </p>
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSafetyConfirm(false)}
                    className="rounded-xl bg-[#3C4043] px-4 py-2 text-sm font-medium text-white hover:bg-[#4A4E52]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmBlockAndReport}
                    className="rounded-xl bg-[#EA4335] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93025]"
                  >
                    End &amp; Block
                  </button>
                </div>
              </div>
            </div>
          )}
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
                  Recharge Credit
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
