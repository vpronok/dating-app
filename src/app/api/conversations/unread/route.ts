import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const [matches, blocks] = await Promise.all([
    prisma.match.findMany({
      where: { OR: [{ userAId: meId }, { userBId: meId }] },
      select: {
        userAId: true,
        userBId: true,
        conversation: { select: { id: true } },
      },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
      select: { blockerId: true, blockedId: true },
    }),
  ])

  const blockedIds = new Set(
    blocks.map((b) => (b.blockerId === meId ? b.blockedId : b.blockerId))
  )

  const convoIds = matches
    .filter((m) => {
      const otherId = m.userAId === meId ? m.userBId : m.userAId
      return m.conversation && !blockedIds.has(otherId)
    })
    .map((m) => m.conversation!.id)

  if (convoIds.length === 0) {
    return NextResponse.json({ total: 0, byConversation: {} })
  }

  const grouped = await prisma.message.groupBy({
    by: ["conversationId"],
    where: {
      conversationId: { in: convoIds },
      senderId: { not: meId },
      status: { not: "READ" },
    },
    _count: { _all: true },
  })

  const byConversation: Record<string, number> = {}
  let total = 0
  for (const row of grouped) {
    byConversation[row.conversationId] = row._count._all
    total += row._count._all
  }

  return NextResponse.json({ total, byConversation })
}
