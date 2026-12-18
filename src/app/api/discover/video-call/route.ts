import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { haversineKm } from "@/lib/geo"
import { hasPaidContactAccess, redactContactInfo } from "@/lib/contact-filter"

const startCallSchema = z.object({
  targetUserId: z.string().min(1),
})

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const [me, meUser, blocks, matches] = await Promise.all([
    prisma.profile.findUnique({ where: { userId: meId } }),
    prisma.user.findUnique({
      where: { id: meId },
      select: { coinBalance: true, premiumUntil: true },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.match.findMany({
      where: { OR: [{ userAId: meId }, { userBId: meId }] },
      include: { conversation: { select: { id: true } } },
    }),
  ])

  const viewerHasPaidAccess = meUser ? hasPaidContactAccess(meUser) : false
  const blockedIds = blocks.map((b) =>
    b.blockerId === meId ? b.blockedId : b.blockerId
  )

  const convoByOther = new Map<string, string>()
  for (const m of matches) {
    const otherId = m.userAId === meId ? m.userBId : m.userAId
    if (m.conversation?.id) {
      convoByOther.set(otherId, m.conversation.id)
    }
  }

  const profiles = await prisma.profile.findMany({
    where: {
      userId: { not: meId, notIn: blockedIds },
      user: { isActive: true },
    },
    include: {
      user: { select: { lastActiveAt: true, boostedUntil: true } },
      photos: {
        where: { status: { not: "REJECTED" } },
        orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
        take: 1,
      },
    },
    orderBy: { user: { lastActiveAt: "desc" } },
    take: 60,
  })

  const now = new Date()
  const users = profiles
    .map((p) => {
      let distanceKm: number | null = null
      if (
        me?.latitude != null &&
        me?.longitude != null &&
        p.latitude != null &&
        p.longitude != null
      ) {
        distanceKm = Math.round(
          haversineKm(me.latitude, me.longitude, p.latitude, p.longitude)
        )
      }
      const age = Math.floor(
        (now.getTime() - new Date(p.birthDate).getTime()) /
          (1000 * 60 * 60 * 24 * 365.25)
      )
      const conversationId = convoByOther.get(p.userId) ?? null
      return {
        userId: p.userId,
        displayName: p.displayName,
        age,
        city: p.city,
        bio:
          p.bio && !viewerHasPaidAccess
            ? redactContactInfo(p.bio).content
            : p.bio,
        isVerified: p.isVerified,
        isBoosted: Boolean(p.user.boostedUntil && p.user.boostedUntil > now),
        photo: p.photos[0]?.url ?? null,
        distanceKm,
        isMatched: Boolean(conversationId),
        conversationId,
        lastActiveAt: p.user.lastActiveAt.toISOString(),
      }
    })
    .sort((a, b) => {
      if (a.isMatched !== b.isMatched) return a.isMatched ? -1 : 1
      if (a.isBoosted !== b.isBoosted) return a.isBoosted ? -1 : 1
      return (
        new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
      )
    })

  return NextResponse.json({ users })
}

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const parsed = startCallSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user" }, { status: 400 })
  }

  const { targetUserId } = parsed.data
  if (targetUserId === meId) {
    return NextResponse.json(
      { error: "You cannot call yourself" },
      { status: 400 }
    )
  }

  const [target, block] = await Promise.all([
    prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        profile: {
          include: {
            photos: {
              where: { status: { not: "REJECTED" } },
              orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
              take: 1,
            },
          },
        },
      },
    }),
    prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: meId, blockedId: targetUserId },
          { blockerId: targetUserId, blockedId: meId },
        ],
      },
      select: { id: true },
    }),
  ])

  if (!target || !target.isActive || !target.profile) {
    return NextResponse.json({ error: "User not available" }, { status: 404 })
  }
  if (block) {
    return NextResponse.json(
      { error: "Calling is unavailable for this user" },
      { status: 403 }
    )
  }

  const [userAId, userBId] = [meId, targetUserId].sort()

  const match = await prisma.match.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    update: {},
    create: {
      userAId,
      userBId,
      conversation: { create: {} },
    },
    include: { conversation: { select: { id: true } } },
  })

  let conversationId = match.conversation?.id
  if (!conversationId) {
    const convo = await prisma.conversation.create({
      data: { matchId: match.id },
      select: { id: true },
    })
    conversationId = convo.id
  }

  return NextResponse.json({
    ok: true,
    conversationId,
    otherUser: {
      id: target.id,
      displayName: target.profile.displayName,
      photo: target.profile.photos[0]?.url ?? null,
      isVerified: target.profile.isVerified,
      city: target.profile.city,
    },
  })
}
