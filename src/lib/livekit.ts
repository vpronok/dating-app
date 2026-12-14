import { randomUUID } from "crypto"
import jwt from "jsonwebtoken"

export type VideoCallQuality = "DATA_SAVER" | "STANDARD" | "HD" | "AUDIO_ONLY"

export const VIDEO_CALL_QUALITY_OPTIONS: Array<{
  value: VideoCallQuality
  label: string
  description: string
  width: number
  height: number
  frameRate: number
  maxBitrate: number
}> = [
  {
    value: "DATA_SAVER",
    label: "Data Saver (240p)",
    description: "Default · Ultra-low mobile data (~1.2 MB/min), smooth on 3G/4G",
    width: 426,
    height: 240,
    frameRate: 15,
    maxBitrate: 150_000,
  },
  {
    value: "STANDARD",
    label: "Standard (480p)",
    description: "Balanced video clarity & data usage (~5 MB/min)",
    width: 854,
    height: 480,
    frameRate: 24,
    maxBitrate: 650_000,
  },
  {
    value: "HD",
    label: "High Quality (720p)",
    description: "Crisp HD video — best on Wi-Fi (~13 MB/min)",
    width: 1280,
    height: 720,
    frameRate: 30,
    maxBitrate: 1_800_000,
  },
  {
    value: "AUDIO_ONLY",
    label: "Audio Only",
    description: "Minimal data usage (~0.4 MB/min) — camera stays off",
    width: 0,
    height: 0,
    frameRate: 0,
    maxBitrate: 0,
  },
]

export function normalizeVideoQuality(value?: string | null): VideoCallQuality {
  if (
    value === "DATA_SAVER" ||
    value === "STANDARD" ||
    value === "HD" ||
    value === "AUDIO_ONLY"
  ) {
    return value
  }
  return "DATA_SAVER"
}

export function getLiveKitConfig() {
  const url = (process.env.LIVEKIT_URL ?? "").trim()
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim()
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim()
  return {
    url,
    apiKey,
    apiSecret,
    configured: Boolean(url && apiKey && apiSecret),
  }
}

export function isLiveKitConfigured(): boolean {
  return getLiveKitConfig().configured
}

/**
 * Mints a standard LiveKit HS256 participant access token with recording
 * explicitly disabled (`roomRecord: false`). No call recordings are made.
 */
export function createLiveKitToken({
  roomName,
  participantIdentity,
  participantName,
  ttlSeconds = 7200,
}: {
  roomName: string
  participantIdentity: string
  participantName: string
  ttlSeconds?: number
}): string {
  const { apiKey, apiSecret, configured } = getLiveKitConfig()
  if (!configured) {
    throw new Error("LiveKit is not configured")
  }

  return jwt.sign(
    {
      name: participantName,
      video: {
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
        roomRecord: false,
      },
    },
    apiSecret,
    {
      algorithm: "HS256",
      issuer: apiKey,
      subject: participantIdentity,
      jwtid: randomUUID(),
      expiresIn: ttlSeconds,
    }
  )
}
