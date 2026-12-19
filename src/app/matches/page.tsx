export const instant = false

import { redirect } from "next/navigation"
import Link from "next/link"
import { BadgeCheck, Camera, ChevronRight, Phone } from "lucide-react"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { hasPaidContactAccess, redactContactInfo } from "@/lib/contact-filter"
import { formatCallPreview } from "@/lib/call-log"
import { requireProfileOrRedirect } from "@/lib/require-profile"
import AppNav from "@/components/app-nav"
import MatchUnreadBadge from "./match-unread-badge"
import MatchPresenceDot from "./match-presence-dot"

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?"
  )
}

export default async function MatchesPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")
  const meId = session.user.id
  await requireProfileOrRedirect(meId)
  const isAdmin = (session.user as { role?: string }).role === "ADMIN"

  const [matches, meUser] = await Promise.all([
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
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findUnique({
      where: { id: meId },
      select: { coinBalance: true, premiumUntil: true },
    }),
  ])

  const viewerHasPaidAccess = meUser ? hasPaidContactAccess(meUser) : false

  const blockRows = await prisma.block.findMany({
    where: { OR: [{ blockerId: meId }, { blockedId: meId }] },
    select: { blockerId: true, blockedId: true },
  })
  const blockedIds = new Set(
    blockRows.map((b) => (b.blockerId === meId ? b.blockedId : b.blockerId))
  )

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

  const rows = matches
    .map((m) => {
      const other = m.userAId === meId ? m.userB : m.userA
      const lastMsg = m.conversation?.messages[0]
      const lastActivity =
        m.conversation?.lastMessageAt ?? lastMsg?.createdAt ?? m.createdAt
      const conversationId = m.conversation?.id
      const rawPreview = lastMsg?.content || "New match — say hi!"
      const previewText =
        lastMsg?.type === "IMAGE"
          ? "Photo"
          : lastMsg?.type === "CALL"
            ? formatCallPreview(lastMsg.content, lastMsg.senderId === meId)
            : lastMsg && lastMsg.senderId !== meId && !viewerHasPaidAccess
              ? redactContactInfo(rawPreview).content
              : rawPreview
      return {
        conversationId,
        otherId: other.id,
        name: other.profile?.displayName ?? "Unknown",
        city: other.profile?.city ?? null,
        isVerified: other.profile?.isVerified ?? false,
        photo: other.profile?.photos?.[0]?.url ?? null,
        unreadCount: conversationId ? unreadMap.get(conversationId) ?? 0 : 0,
        isImagePreview: lastMsg?.type === "IMAGE",
        isCallPreview: lastMsg?.type === "CALL",
        preview: previewText,
        lastActivity: lastActivity.getTime(),
      }
    })
    .filter((r) => r.conversationId && !blockedIds.has(r.otherId))
    .sort((a, b) => b.lastActivity - a.lastActivity)

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <AppNav isAdmin={isAdmin} />

      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:px-6 sm:py-8 md:pb-10">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Messages & Matches
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {rows.length === 0
                ? "Browse Find your Match to connect with someone new"
                : `${rows.length} active ${rows.length === 1 ? "conversation" : "conversations"}`}
            </p>
          </div>
          <Link
            href="/discover"
            className="rounded-full bg-pink-500 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-pink-600"
          >
            Find your Match
          </Link>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-xs">
            <p className="text-base font-semibold text-slate-900">
              No matches yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Head over to Find your Match and like profiles to start chatting.
            </p>
            <Link
              href="/discover"
              className="mt-4 inline-block rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:from-pink-600 hover:to-rose-600"
            >
              Find your Match
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            {rows.map((r) => (
              <li key={r.conversationId}>
                <Link
                  href={`/chat/${r.conversationId}`}
                  className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-pink-50/50"
                >
                  <div className="relative shrink-0">
                    {r.photo ? (
                      <img
                        src={r.photo}
                        alt={r.name}
                        className="h-13 w-13 rounded-full object-cover ring-2 ring-pink-100"
                      />
                    ) : (
                      <div className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-base font-semibold text-white ring-2 ring-pink-100">
                        {getInitials(r.name)}
                      </div>
                    )}
                    <MatchPresenceDot userId={r.otherId} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate font-semibold text-slate-900">
                        <span className="truncate">{r.name}</span>
                        {r.isVerified && (
                          <BadgeCheck
                            aria-label="Verified profile"
                            className="h-4 w-4 shrink-0 fill-sky-500 text-white"
                          />
                        )}
                      </span>
                      {r.city && (
                        <span className="shrink-0 text-xs text-slate-400">
                          {r.city}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-slate-500">
                      {r.isImagePreview && (
                        <Camera className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      {r.isCallPreview && (
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate">{r.preview}</span>
                    </p>
                  </div>
                  {r.conversationId && (
                    <MatchUnreadBadge
                      conversationId={r.conversationId}
                      initialCount={r.unreadCount}
                    />
                  )}
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
