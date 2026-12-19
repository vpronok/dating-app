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

  const [me, meUser] = await Promise.all([
    prisma.profile.findUnique({ where: { userId: meId } }),
    prisma.user.findUnique({
      where: { id: meId },
      select: { coinBalance: true, premiumUntil: true },
    }),
  ])
  if (!me) {
    return NextResponse.json({ error: "Complete your profile first" }, { status: 400 })
  }
  const viewerHasPaidAccess = meUser ? hasPaidContactAccess(meUser) : false

  const pref = await prisma.preference.findUnique({ where: { userId: meId } })
  const hasSavedPref = Boolean(pref)
  const minAge = pref?.minAge ?? 18
  const maxAge = pref?.maxAge ?? 99
  const maxDistanceKm = pref?.maxDistanceKm ?? 50
  const seekingGendersLower = (pref?.seekingGenders ?? [])
    .map((g) => g.trim().toLowerCase())
    .filter(Boolean)

  // Keep all previously liked and passed profiles visible with status badges;
  // only exclude blocked users and self.
  const [swipes, blocks, matches] = await Promise.all([
    prisma.swipe.findMany({
      where: { swiperId: meId },
      select: { swipeeId: true, type: true },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.match.findMany({
      where: { OR: [{ userAId: meId }, { userBId: meId }] },
      select: {
        userAId: true,
        userBId: true,
        conversation: { select: { id: true } },
      },
    }),
  ])

  const swipeMap = new Map<string, "LIKE" | "SUPERLIKE" | "PASS">()
  for (const s of swipes) {
    if (s.type === "LIKE" || s.type === "SUPERLIKE" || s.type === "PASS") {
      swipeMap.set(s.swipeeId, s.type)
    }
  }

  const matchMap = new Map<string, string | null>()
  for (const m of matches) {
    const otherId = m.userAId === meId ? m.userBId : m.userAId
    matchMap.set(otherId, m.conversation?.id ?? null)
  }

  const blockedIds = [
    ...new Set(
      blocks.map((b) => (b.blockerId === meId ? b.blockedId : b.blockerId))
    ),
  ]

  const now = new Date()
  const maxBirth = new Date(now.getFullYear() - minAge, now.getMonth(), now.getDate())
  const minBirth = new Date(now.getFullYear() - maxAge - 1, now.getMonth(), now.getDate())

  const [candidates, totalCount] = await Promise.all([
    prisma.profile.findMany({
      where: {
        userId: { not: meId, notIn: blockedIds },
        user: { isActive: true },
        ...(hasSavedPref ? { birthDate: { lte: maxBirth, gte: minBirth } } : {}),
      },
      include: {
        user: { select: { boostedUntil: true, lastActiveAt: true } },
        photos: {
          where: { status: { not: "REJECTED" } },
          orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
        },
      },
      take: 250,
    }),
    prisma.profile.count({
      where: {
        userId: { not: meId, notIn: blockedIds },
        user: { isActive: true },
      },
    }),
  ])

  const results = candidates
    .filter((c) => {
      if (seekingGendersLower.length === 0) return true
      return seekingGendersLower.includes(c.gender.trim().toLowerCase())
    })
    .map((c) => {
      let distanceKm: number | null = null
      if (
        me.latitude != null && me.longitude != null &&
        c.latitude != null && c.longitude != null
      ) {
        distanceKm = Math.round(
          haversineKm(me.latitude, me.longitude, c.latitude, c.longitude)
        )
      }
      const age = Math.floor(
        (now.getTime() - new Date(c.birthDate).getTime()) /
          (1000 * 60 * 60 * 24 * 365.25)
      )
      const isBoosted = Boolean(
        c.user.boostedUntil && c.user.boostedUntil > now
      )
      const mySwipeType = swipeMap.get(c.userId) ?? null
      const likedType =
        mySwipeType === "LIKE" || mySwipeType === "SUPERLIKE"
          ? mySwipeType
          : null
      const isMatched = matchMap.has(c.userId)
      const conversationId = matchMap.get(c.userId) ?? null

      return {
        userId: c.userId,
        displayName: c.displayName,
        bio:
          c.bio && !viewerHasPaidAccess
            ? redactContactInfo(c.bio).content
            : c.bio,
        city: c.city,
        age,
        interests: c.interests,
        isVerified: c.isVerified,
        isBoosted,
        mySwipeType,
        previouslyLiked: Boolean(likedType),
        likedType,
        isMatched,
        conversationId,
        lastActiveAt: c.user.lastActiveAt.toISOString(),
        photos: c.photos.map((p) => p.url),
        distanceKm,
      }
    })
    .filter((c) => {
      // Only enforce max distance when the user has explicitly saved preferences
      // AND both users have GPS coordinates (never hide profiles that haven't set GPS).
      if (!hasSavedPref) return true
      if (me.latitude == null || me.longitude == null) return true
      if (c.distanceKm == null) return true
      return c.distanceKm <= maxDistanceKm
    })
    .sort((a, b) => {
      if (a.isBoosted !== b.isBoosted) return a.isBoosted ? -1 : 1
      const rank = (t: string | null) =>
        t === null ? 0 : t === "LIKE" || t === "SUPERLIKE" ? 1 : 2
      const rDiff = rank(a.mySwipeType) - rank(b.mySwipeType)
      if (rDiff !== 0) return rDiff
      return (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9)
    })
    .slice(0, 100)

  return NextResponse.json({ candidates: results, totalCount })
}
