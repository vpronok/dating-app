export const instant = false

import { redirect, notFound } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { hasPaidContactAccess, redactContactInfo } from "@/lib/contact-filter"
import { formatCallPreview } from "@/lib/call-log"
import { requireProfileOrRedirect } from "@/lib/require-profile"
import AppNav from "@/components/app-nav"
import ChatSidebar, { type SidebarConversation } from "./chat-sidebar"
import ChatHeader from "./chat-header"
import ChatRoom from "./chat-room"

export default async function ChatPage({
  params,
}: {
  params: Promise<{ conversationId: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")
  const meId = session.user.id
  await requireProfileOrRedirect(meId)
  const { conversationId } = await params

  const [convo, allMatches, blockRows, meUser, appSettings] = await Promise.all([
    prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        match: {
          include: {
            userA: {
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
            },
            userB: {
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
            },
          },
        },
      },
    }),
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
        },
        userB: {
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
        },
      },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.user.findUnique({
      where: { id: meId },
      select: {
        coinBalance: true,
        freeMessagesUsed: true,
        premiumUntil: true,
      },
    }),
    getAppSettings(),
  ])

  if (!convo) notFound()

  const { userAId, userBId } = convo.match
  if (meId !== userAId && meId !== userBId) {
    redirect("/matches")
  }

  const blockedIds = new Set(
    blockRows.map((b) => (b.blockerId === meId ? b.blockedId : b.blockerId))
  )

  const viewerHasPaidAccess = meUser ? hasPaidContactAccess(meUser) : false

  const sidebarConversations: SidebarConversation[] = allMatches
    .map((m): SidebarConversation | null => {
      if (!m.conversation) return null
      const otherUser = m.userAId === meId ? m.userB : m.userA
      if (blockedIds.has(otherUser.id)) return null
      const lastMsg = m.conversation.messages[0]
      const lastActivity =
        m.conversation.lastMessageAt ?? lastMsg?.createdAt ?? m.createdAt
      let previewText = lastMsg?.content ?? null
      if (lastMsg?.type === "CALL" && previewText) {
        previewText = formatCallPreview(previewText, lastMsg.senderId === meId)
      } else if (
        previewText &&
        lastMsg?.senderId !== meId &&
        lastMsg?.type === "TEXT" &&
        !viewerHasPaidAccess
      ) {
        previewText = redactContactInfo(previewText).content
      }
      return {
        conversationId: m.conversation.id,
        otherId: otherUser.id,
        otherName: otherUser.profile?.displayName ?? "Unknown",
        otherPhoto: otherUser.profile?.photos?.[0]?.url ?? null,
        otherVerified: otherUser.profile?.isVerified ?? false,
        lastMessageText: previewText,
        lastMessageType:
          (lastMsg?.type as "TEXT" | "IMAGE" | "CALL" | undefined) ?? null,
        lastActivityAt: lastActivity.toISOString(),
      }
    })
    .filter((item): item is SidebarConversation => item !== null)
    .sort(
      (a, b) =>
        new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
    )

  const other = convo.match.userAId === meId ? convo.match.userB : convo.match.userA
  const otherName = other.profile?.displayName ?? "User"
  const otherPhoto = other.profile?.photos?.[0]?.url ?? null
  const otherCity = other.profile?.city ?? null
  const rawOtherBio = other.profile?.bio ?? null
  const otherBio =
    rawOtherBio && !viewerHasPaidAccess
      ? redactContactInfo(rawOtherBio).content
      : rawOtherBio
  const otherVerified = other.profile?.isVerified ?? false
  const isAdmin = (session.user as { role?: string }).role === "ADMIN"

  const now = new Date()
  const initialWallet = {
    coinBalance: meUser?.coinBalance ?? 0,
    freeMessagesRemaining: Math.max(
      0,
      appSettings.freeMessageLimit - (meUser?.freeMessagesUsed ?? 0)
    ),
    freeMessageLimit: appSettings.freeMessageLimit,
    messageCoinCost: appSettings.messageCoinCost,
    isPremium: Boolean(meUser?.premiumUntil && meUser.premiumUntil > now),
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-slate-100 text-slate-900">
      <AppNav isAdmin={isAdmin} className="hidden md:block" />

      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 overflow-hidden bg-white md:my-3 md:rounded-2xl md:border md:border-slate-200/80 md:shadow-sm">
        <ChatSidebar
          conversations={sidebarConversations}
          activeConversationId={conversationId}
        />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
          <ChatHeader
            conversationId={conversationId}
            otherUserId={other.id}
            otherName={otherName}
            otherPhoto={otherPhoto}
            otherCity={otherCity}
            otherBio={otherBio}
            otherVerified={otherVerified}
            otherLastActiveAt={other.lastActiveAt.toISOString()}
          />
          <ChatRoom
            conversationId={conversationId}
            meId={meId}
            otherName={otherName}
            otherPhoto={otherPhoto}
            initialWallet={initialWallet}
          />
        </main>
      </div>
    </div>
  )
}
