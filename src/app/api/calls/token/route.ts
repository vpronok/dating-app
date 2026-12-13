import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import {
  createLiveKitToken,
  getLiveKitConfig,
  normalizeVideoQuality,
} from "@/lib/livekit"

const schema = z.object({
  conversationId: z.string().min(1),
  roomName: z.string().min(4).max(160),
  mode: z.enum(["AUDIO", "VIDEO"]).default("VIDEO"),
  role: z.enum(["CALLER", "CALLEE"]).default("CALLER"),
})

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const lk = getLiveKitConfig()
  if (!lk.configured) {
    return NextResponse.json(
      {
        error:
          "Voice & video calling is not configured yet. Add LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET to .env.",
        code: "LIVEKIT_NOT_CONFIGURED",
      },
      { status: 503 }
    )
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid call token request" }, { status: 400 })
  }

  const { conversationId, roomName, role } = parsed.data
  if (!roomName.startsWith("spark-call-")) {
    return NextResponse.json({ error: "Invalid call room" }, { status: 400 })
  }

  const convo = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { match: true },
  })
  if (
    !convo ||
    (convo.match.userAId !== meId && convo.match.userBId !== meId)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const otherUserId =
    convo.match.userAId === meId ? convo.match.userBId : convo.match.userAId

  const [block, meUser, settings] = await Promise.all([
    prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: meId, blockedId: otherUserId },
          { blockerId: otherUserId, blockedId: meId },
        ],
      },
      select: { id: true },
    }),
    prisma.user.findUnique({
      where: { id: meId },
      select: {
        coinBalance: true,
        premiumUntil: true,
        profile: { select: { displayName: true } },
        preference: { select: { videoCallQuality: true } },
      },
    }),
    getAppSettings(),
  ])

  if (block) {
    return NextResponse.json(
      { error: "Calling is unavailable for this conversation" },
      { status: 403 }
    )
  }

  const isPremium = Boolean(
    meUser?.premiumUntil && meUser.premiumUntil > new Date()
  )
  const coinBalance = meUser?.coinBalance ?? 0
  const callCoinsPerMinute = settings.callCoinsPerMinute

  if (role === "CALLER" && !isPremium && callCoinsPerMinute > 0 && coinBalance < callCoinsPerMinute) {
    return NextResponse.json(
      {
        error: `Calls cost ${callCoinsPerMinute} coins/min (free for Premium). Recharge coins or upgrade to Premium to call.`,
        code: "INSUFFICIENT_COINS",
        required: callCoinsPerMinute,
      },
      { status: 402 }
    )
  }

  const token = createLiveKitToken({
    roomName,
    participantIdentity: meId,
    participantName: meUser?.profile?.displayName ?? "SparkLovo Member",
  })

  return NextResponse.json({
    url: lk.url,
    token,
    roomName,
    callCoinsPerMinute,
    isPremium,
    coinBalance,
    videoCallQuality: normalizeVideoQuality(meUser?.preference?.videoCallQuality),
    recorded: false,
  })
}
