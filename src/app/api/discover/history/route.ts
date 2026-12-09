import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { haversineKm } from "@/lib/geo"
import { hasPaidContactAccess, redactContactInfo } from "@/lib/contact-filter"

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const { searchParams } = new URL(req.url)
  const filter = (searchParams.get("filter") ?? "all").toLowerCase()

  const [me, meUser, blocks] = await Promise.all([
    prisma.profile.findUnique({
      where: { userId: meId },
      select: { latitude: true, longitude: true },
    }),
    prisma.user.findUnique({
      where: { id: meId },
      select: { coinBalance: true, premiumUntil: true },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
      select: { blockerId: true, blockedId: true },
    }),
  ])

  const viewerHasPaidAccess = meUser ? hasPaidContactAccess(meUser) : false
  const blockedIds = new Set(
    blocks.map((b) => (b.blockerId === meId ? b.blockedId : b.blockerId))
  )

  const swipeTypeFilter =
    filter === "liked"
      ? { in: ["LIKE" as const, "SUPERLIKE" as const] }
      : filter === "passed"
        ? "PASS" as const
        : undefined

  const swipes = await prisma.swipe.findMany({
    where: {
      swiperId: meId,
      ...(swipeTypeFilter ? { type: swipeTypeFilter } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      swipee: {
        select: {
          id: true,
          isActive: true,
          profile: {
            include: {
              photos: {
                where: { status: { not: "REJECTED" } },
                orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
              },
            },
          },
        },
      },
    },
  })

  const visibleSwipes = swipes.filter(
    (s) =>
      s.swipee.isActive &&
      s.swipee.profile &&
      !blockedIds.has(s.swipeeId)
  )

  // Look up existing matches / conversations for these users
  const targetIds = visibleSwipes.map((s) => s.swipeeId)
  const existingMatches =
    targetIds.length > 0
      ? await prisma.match.findMany({
          where: {
            OR: [
              { userAId: meId, userBId: { in: targetIds } },
              { userBId: meId, userAId: { in: targetIds } },
            ],
          },
          include: { conversation: { select: { id: true } } },
        })
      : []

  const convoByOther = new Map<string, string>()
  for (const m of existingMatches) {
    const otherId = m.userAId === meId ? m.userBId : m.userAId
    if (m.conversation?.id) {
      convoByOther.set(otherId, m.conversation.id)
    }
  }

  const now = new Date()
  const items = visibleSwipes.map((s) => {
    const c = s.swipee.profile!
    let distanceKm: number | null = null
    if (
      me?.latitude != null &&
      me?.longitude != null &&
      c.latitude != null &&
      c.longitude != null
    ) {
      distanceKm = Math.round(
        haversineKm(me.latitude, me.longitude, c.latitude, c.longitude)
      )
    }
    const age = Math.floor(
      (now.getTime() - new Date(c.birthDate).getTime()) /
        (1000 * 60 * 60 * 24 * 365.25)
    )
    const conversationId = convoByOther.get(s.swipeeId) ?? null
    return {
      userId: s.swipeeId,
      displayName: c.displayName,
      bio:
        c.bio && !viewerHasPaidAccess
          ? redactContactInfo(c.bio).content
          : c.bio,
      city: c.city,
      age,
      interests: c.interests,
      isVerified: c.isVerified,
      photos: c.photos.map((p) => p.url),
      distanceKm,
      swipeType: s.type,
      swipedAt: s.createdAt.toISOString(),
      isMatched: conversationId !== null,
      conversationId,
    }
  })

  return NextResponse.json({ items })
}
