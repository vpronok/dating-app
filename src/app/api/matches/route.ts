import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser } from "@/lib/mobile-auth"
import { hasPaidContactAccess, redactContactInfo } from "@/lib/contact-filter"

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const [matches, blocks, meUser] = await Promise.all([
    prisma.match.findMany({
      where: { OR: [{ userAId: meId }, { userBId: meId }] },
      include: {
        conversation: {
          include: {
            messages: {
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        },
        userA: {
          select: {
            id: true,
            lastActiveAt: true,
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
        },
        userB: {
          select: {
            id: true,
            lastActiveAt: true,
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
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.user.findUnique({
      where: { id: meId },
      select: { coinBalance: true, premiumUntil: true },
    }),
  ])

  const blockedIds = new Set(
    blocks.map((b) => (b.blockerId === meId ? b.blockedId : b.blockerId))
  )
  const viewerHasPaidAccess = meUser ? hasPaidContactAccess(meUser) : false

  const convoIds = matches
    .map((m) => m.conversation?.id)
    .filter((id): id is string => Boolean(id))

  const unreadGroups =
    convoIds.length > 0
      ? await prisma.message.groupBy({
          by: ["conversationId"],
          where: {
            conversationId: { in: convoIds },
            senderId: { not: meId },
            status: { not: "READ" },
          },
          _count: { _all: true },
        })
      : []

  const unreadMap = new Map(
    unreadGroups.map((g) => [g.conversationId, g._count._all])
  )

  const items = matches
    .map((m) => {
      const other = m.userAId === meId ? m.userB : m.userA
      if (!m.conversation || blockedIds.has(other.id)) return null

      const lastMsg = m.conversation.messages[0] ?? null
      const lastActivity =
        m.conversation.lastMessageAt ?? lastMsg?.createdAt ?? m.createdAt

      let lastMessageContent = lastMsg?.content ?? null
      let lastMessageRedacted = false
      if (
        lastMsg &&
        lastMsg.type === "TEXT" &&
        lastMsg.senderId !== meId &&
        !viewerHasPaidAccess
      ) {
        const res = redactContactInfo(lastMsg.content)
        lastMessageContent = res.content
        lastMessageRedacted = res.redacted
      }

      const rawBio = other.profile?.bio ?? null
      const safeBio =
        rawBio && !viewerHasPaidAccess
          ? redactContactInfo(rawBio).content
          : rawBio

      return {
        matchId: m.id,
        conversationId: m.conversation.id,
        otherUser: {
          id: other.id,
          displayName: other.profile?.displayName ?? "User",
          city: other.profile?.city ?? null,
          bio: safeBio,
          isVerified: other.profile?.isVerified ?? false,
          photo: other.profile?.photos?.[0]?.url ?? null,
          lastActiveAt: other.lastActiveAt.toISOString(),
        },
        unreadCount: unreadMap.get(m.conversation.id) ?? 0,
        lastMessage: lastMsg
          ? {
              id: lastMsg.id,
              senderId: lastMsg.senderId,
              type: lastMsg.type,
              content: lastMessageContent,
              hasRedactedContact: lastMessageRedacted,
              createdAt: lastMsg.createdAt.toISOString(),
            }
          : null,
        lastActivityAt: lastActivity.toISOString(),
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort(
      (a, b) =>
        new Date(b.lastActivityAt).getTime() -
        new Date(a.lastActivityAt).getTime()
    )

  return NextResponse.json({ matches: items })
}
