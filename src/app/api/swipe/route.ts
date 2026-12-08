import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { sendPushToUser } from "@/lib/push/fcm"

const schema = z.object({
  swipeeId: z.string().min(1),
  type: z.enum(["LIKE", "PASS", "SUPERLIKE"]),
})

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 })
  }
  const { swipeeId, type } = parsed.data

  if (swipeeId === meId) {
    return NextResponse.json({ error: "Cannot swipe yourself" }, { status: 400 })
  }

  let updatedCoinBalance: number | undefined

  if (type === "SUPERLIKE") {
    const settings = await getAppSettings()
    const cost = settings.superLikeCoinCost

    const spendResult = await prisma.$transaction(async (tx) => {
      if (cost > 0) {
        const decremented = await tx.user.updateMany({
          where: { id: meId, coinBalance: { gte: cost } },
          data: { coinBalance: { decrement: cost } },
        })
        if (decremented.count === 0) {
          return { ok: false as const, required: cost }
        }

        const after = await tx.user.findUnique({
          where: { id: meId },
          select: { coinBalance: true },
        })
        const balanceAfter = after?.coinBalance ?? 0

        await tx.coinTransaction.create({
          data: {
            userId: meId,
            amount: -cost,
            balanceAfter,
            type: "SUPERLIKE_SPEND",
            description: "Sent Super Like",
            reference: swipeeId,
          },
        })

        await tx.swipe.upsert({
          where: { swiperId_swipeeId: { swiperId: meId, swipeeId } },
          update: { type },
          create: { swiperId: meId, swipeeId, type },
        })

        return { ok: true as const, balanceAfter }
      }

      await tx.swipe.upsert({
        where: { swiperId_swipeeId: { swiperId: meId, swipeeId } },
        update: { type },
        create: { swiperId: meId, swipeeId, type },
      })
      return { ok: true as const, balanceAfter: undefined }
    })

    if (!spendResult.ok) {
      return NextResponse.json(
        {
          error: `You need ${spendResult.required} coins to send a Super Like.`,
          code: "INSUFFICIENT_COINS",
          required: spendResult.required,
        },
        { status: 402 }
      )
    }

    updatedCoinBalance = spendResult.balanceAfter
  } else {
    // record (or update) my decision
    await prisma.swipe.upsert({
      where: { swiperId_swipeeId: { swiperId: meId, swipeeId } },
      update: { type },
      create: { swiperId: meId, swipeeId, type },
    })
  }

  if (type === "PASS") {
    return NextResponse.json({ match: false })
  }

  // did they already like me?
  const reciprocal = await prisma.swipe.findUnique({
    where: { swiperId_swipeeId: { swiperId: swipeeId, swipeeId: meId } },
  })
  const likedBack =
    reciprocal && (reciprocal.type === "LIKE" || reciprocal.type === "SUPERLIKE")

  if (!likedBack) {
    return NextResponse.json({
      match: false,
      coinBalance: updatedCoinBalance,
    })
  }

  // it's a match — store with consistent ordering, create the conversation
  const [userAId, userBId] = [meId, swipeeId].sort()

  const match = await prisma.match.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    update: {},
    create: {
      userAId,
      userBId,
      conversation: { create: {} },
    },
    include: {
      conversation: { select: { id: true } },
    },
  })

  // Fire-and-forget push notification to the matched partner's Android device(s)
  prisma.profile
    .findUnique({ where: { userId: meId }, select: { displayName: true } })
    .then((myProfile) =>
      sendPushToUser(swipeeId, {
        title: "It's a Match!",
        body: `You and ${myProfile?.displayName ?? "someone new"} liked each other.`,
        data: {
          type: "NEW_MATCH",
          matchId: match.id,
          conversationId: match.conversation?.id ?? "",
        },
      })
    )
    .catch(() => {})

  return NextResponse.json({
    match: true,
    matchId: match.id,
    conversationId: match.conversation?.id ?? null,
    coinBalance: updatedCoinBalance,
  })
}
