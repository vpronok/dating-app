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
  const minAge = pref?.minAge ?? 18
  const maxAge = pref?.maxAge ?? 99
  const maxDistanceKm = pref?.maxDistanceKm ?? 50
  const seekingGenders = pref?.seekingGenders ?? []

  // Keep previously liked profiles in Discover; only exclude passed & blocked users
  const [swipes, blocks] = await Promise.all([
    prisma.swipe.findMany({
      where: { swiperId: meId },
      select: { swipeeId: true, type: true },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
      select: { blockerId: true, blockedId: true },
    }),
  ])

  const passedIds: string[] = []
  const likedMap = new Map<string, "LIKE" | "SUPERLIKE">()
  for (const s of swipes) {
    if (s.type === "PASS") {
      passedIds.push(s.swipeeId)
    } else if (s.type === "LIKE" || s.type === "SUPERLIKE") {
      likedMap.set(s.swipeeId, s.type)
    }
  }

  const blockedIds = blocks.map((b) =>
    b.blockerId === meId ? b.blockedId : b.blockerId
  )
  const excludeIds = [...new Set([...passedIds, ...blockedIds])]

  const now = new Date()
  const maxBirth = new Date(now.getFullYear() - minAge, now.getMonth(), now.getDate())
  const minBirth = new Date(now.getFullYear() - maxAge - 1, now.getMonth(), now.getDate())

  const candidates = await prisma.profile.findMany({
    where: {
      userId: { not: meId, notIn: excludeIds },
      user: { isActive: true },
      birthDate: { lte: maxBirth, gte: minBirth },
      ...(seekingGenders.length > 0 ? { gender: { in: seekingGenders } } : {}),
    },
    include: {
      user: { select: { boostedUntil: true } },
      photos: {
        where: { status: { not: "REJECTED" } },
        orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
      },
    },
    take: 200,
  })

  const results = candidates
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
      const likedType = likedMap.get(c.userId) ?? null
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
        previouslyLiked: Boolean(likedType),
        likedType,
        photos: c.photos.map((p) => p.url),
        distanceKm,
      }
    })
    .filter((c) => {
      if (me.latitude == null || me.longitude == null) return true
      if (c.distanceKm == null) return false
      return c.distanceKm <= maxDistanceKm
    })
    .sort((a, b) => {
      if (a.isBoosted !== b.isBoosted) return a.isBoosted ? -1 : 1
      if (a.previouslyLiked !== b.previouslyLiked) {
        return a.previouslyLiked ? 1 : -1
      }
      return (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9)
    })
    .slice(0, 30)

  return NextResponse.json({ candidates: results })
}
