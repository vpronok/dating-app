import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import {
  containsContactInfo,
  hasPaidContactAccess,
  redactContactInfo,
} from "@/lib/contact-filter"
import { sendPushToUser } from "@/lib/push/fcm"

const schema = z.object({
  targetUserId: z.string().min(1),
  content: z.string().trim().min(1, "Enter a message").max(1000, "Message is too long"),
})

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const meId = authUser.id

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message request" },
      { status: 400 }
    )
  }

  const { targetUserId, content } = parsed.data
  if (targetUserId === meId) {
    return NextResponse.json(
      { error: "You cannot message yourself" },
      { status: 400 }
    )
  }

  const [targetUser, block] = await Promise.all([
    prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        isActive: true,
        coinBalance: true,
        premiumUntil: true,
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

  if (!targetUser || !targetUser.isActive) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }
  if (block) {
    return NextResponse.json(
      { error: "Unable to message this user" },
      { status: 403 }
    )
  }

  const settings = await getAppSettings()
  const freeMessageLimit = settings.freeMessageLimit
  const messageCoinCost = settings.messageCoinCost
  const [userAId, userBId] = [meId, targetUserId].sort()

  const txResult = await prisma.$transaction(async (tx) => {
    const me = await tx.user.findUnique({
      where: { id: meId },
      select: {
        coinBalance: true,
        freeMessagesUsed: true,
        premiumUntil: true,
      },
    })
    if (!me) {
      return { ok: false as const, status: 404, error: "User not found" }
    }

    const isPremium = Boolean(me.premiumUntil && me.premiumUntil > new Date())
    const senderHasPaidAccess = isPremium || me.coinBalance > 0

    if (!senderHasPaidAccess && containsContactInfo(content)) {
      return {
        ok: false as const,
        status: 403,
        code: "CONTACT_RESTRICTED",
        error:
          "Sharing phone numbers or social handles is locked on the free plan. Buy coins or upgrade to Premium to share contact details.",
      }
    }

    let nextCoinBalance = me.coinBalance
    let nextFreeUsed = me.freeMessagesUsed

    if (!isPremium) {
      if (me.freeMessagesUsed < freeMessageLimit) {
        nextFreeUsed = me.freeMessagesUsed + 1
        await tx.user.update({
          where: { id: meId },
          data: { freeMessagesUsed: nextFreeUsed },
        })
      } else if (messageCoinCost > 0) {
        const decremented = await tx.user.updateMany({
          where: { id: meId, coinBalance: { gte: messageCoinCost } },
          data: { coinBalance: { decrement: messageCoinCost } },
        })
        if (decremented.count === 0) {
          return {
            ok: false as const,
            status: 402,
            code: "INSUFFICIENT_CREDITS",
            error: `You've used all ${freeMessageLimit} free messages. Recharge coins or upgrade to Premium to send a message request.`,
          }
        }
        nextCoinBalance = me.coinBalance - messageCoinCost
        await tx.coinTransaction.create({
          data: {
            userId: meId,
            amount: -messageCoinCost,
            balanceAfter: nextCoinBalance,
            type: "MESSAGE_SPEND",
            description: "Sent message request",
            reference: targetUserId,
          },
        })
      }
    }

    // Ensure sender's swipe record exists (promotes PASS/unswiped to LIKE so they don't reappear in Discover)
    const existingSwipe = await tx.swipe.findUnique({
      where: { swiperId_swipeeId: { swiperId: meId, swipeeId: targetUserId } },
    })
    if (!existingSwipe || existingSwipe.type === "PASS") {
      await tx.swipe.upsert({
        where: { swiperId_swipeeId: { swiperId: meId, swipeeId: targetUserId } },
        update: { type: "LIKE" },
        create: { swiperId: meId, swipeeId: targetUserId, type: "LIKE" },
      })
    }

    // Reuse existing Match + Conversation if present, or create a new direct conversation
    const match = await tx.match.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      update: {},
      create: {
        userAId,
        userBId,
        conversation: { create: {} },
      },
      include: { conversation: true },
    })

    const conversation =
      match.conversation ??
      (await tx.conversation.create({
        data: { matchId: match.id },
      }))

    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        senderId: meId,
        content,
        type: "TEXT",
        status: "SENT",
      },
    })

    await tx.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    })

    return {
      ok: true as const,
      matchId: match.id,
      conversationId: conversation.id,
      message,
      wallet: {
        coinBalance: nextCoinBalance,
        freeMessagesRemaining: Math.max(0, freeMessageLimit - nextFreeUsed),
        isPremium,
      },
    }
  })

  if (!txResult.ok) {
    return NextResponse.json(
      { error: txResult.error, code: txResult.code },
      { status: txResult.status }
    )
  }

  // Send push notification to recipient (redacting contact info if recipient is on free plan)
  const myProfile = await prisma.profile.findUnique({
    where: { userId: meId },
    select: { displayName: true },
  })
  const recipientHasPaid = hasPaidContactAccess(targetUser)
  const preview =
    !recipientHasPaid && containsContactInfo(content)
      ? redactContactInfo(content).content
      : content

  sendPushToUser(targetUserId, {
    title: myProfile?.displayName
      ? `${myProfile.displayName} sent you a message`
      : "New message request on SparkLovo",
    body: preview.slice(0, 120),
    data: {
      type: "NEW_MESSAGE",
      conversationId: txResult.conversationId,
    },
  }).catch(() => {})

  return NextResponse.json(
    {
      ok: true,
      matchId: txResult.matchId,
      conversationId: txResult.conversationId,
      message: txResult.message,
      wallet: txResult.wallet,
    },
    { status: 201 }
  )
}
