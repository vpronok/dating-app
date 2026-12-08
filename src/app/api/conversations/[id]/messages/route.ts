import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { hasPaidContactAccess, redactContactInfo } from "@/lib/contact-filter"

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id
  const { id } = await params

  const [convo, viewer] = await Promise.all([
    prisma.conversation.findUnique({
      where: { id },
      include: { match: true },
    }),
    prisma.user.findUnique({
      where: { id: meId },
      select: { coinBalance: true, premiumUntil: true },
    }),
  ])

  if (!convo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const { userAId, userBId } = convo.match
  if (meId !== userAId && meId !== userBId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const viewerHasPaidAccess = viewer ? hasPaidContactAccess(viewer) : false

  const rawMessages = await prisma.message.findMany({
    where: { conversationId: id },
    orderBy: { createdAt: "asc" },
    take: 100,
  })

  const messages = rawMessages.map((m) => {
    if (viewerHasPaidAccess || m.senderId === meId || m.type !== "TEXT") {
      return { ...m, hasRedactedContact: false }
    }
    const { content, redacted } = redactContactInfo(m.content)
    return { ...m, content, hasRedactedContact: redacted }
  })

  return NextResponse.json({ messages })
}
