import { NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { sendCreditStatementEmail } from "@/lib/email"

const sendSchema = z.object({
  note: z.string().max(500).optional(),
})

async function requireAdmin() {
  const session = await auth()
  if (
    !session?.user?.id ||
    (session.user as { role?: string }).role !== "ADMIN"
  ) {
    return null
  }
  return session.user
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin()
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  const { id } = await params

  const [user, transactions, payments] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        coinBalance: true,
        freeMessagesUsed: true,
        premiumUntil: true,
        profile: { select: { displayName: true, country: true } },
      },
    }),
    prisma.coinTransaction.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.paymentTransaction.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ])

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  let totalAdded = 0
  let totalSpent = 0
  const spendByType = {
    CALL_SPEND: 0,
    MESSAGE_SPEND: 0,
    SUPERLIKE_SPEND: 0,
    BOOST_SPEND: 0,
  }

  for (const t of transactions) {
    if (t.amount > 0) {
      totalAdded += t.amount
    } else if (t.amount < 0) {
      const abs = Math.abs(t.amount)
      totalSpent += abs
      if (t.type in spendByType) {
        spendByType[t.type as keyof typeof spendByType] += abs
      }
    }
  }

  const now = new Date()
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      displayName: user.profile?.displayName ?? null,
      country: user.profile?.country ?? null,
      coinBalance: user.coinBalance,
      freeMessagesUsed: user.freeMessagesUsed,
      isPremium: Boolean(user.premiumUntil && user.premiumUntil > now),
      premiumUntil: user.premiumUntil?.toISOString() ?? null,
    },
    summary: {
      totalAdded,
      totalSpent,
      spendByType,
    },
    transactions: transactions.map((t) => ({
      id: t.id,
      type: t.type,
      description: t.description,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      reference: t.reference,
      createdAt: t.createdAt.toISOString(),
    })),
    payments: payments.map((p) => ({
      id: p.id,
      kind: p.kind,
      provider: p.provider,
      status: p.status,
      amountUsd: p.amountUsd,
      amountKes: p.amountKes,
      coinsGranted: p.coinsGranted,
      premiumDays: p.premiumDays,
      phoneNumber: p.phoneNumber,
      externalRef: p.externalRef,
      failureReason: p.failureReason,
      createdAt: p.createdAt.toISOString(),
    })),
  })
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin()
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const parsed = sendSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid note" }, { status: 400 })
  }

  const [user, transactions, payments] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        coinBalance: true,
        premiumUntil: true,
        profile: { select: { displayName: true } },
      },
    }),
    prisma.coinTransaction.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.paymentTransaction.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ])

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const now = new Date()
  const emailRes = await sendCreditStatementEmail({
    to: user.email,
    displayName: user.profile?.displayName ?? null,
    coinBalance: user.coinBalance,
    isPremium: Boolean(user.premiumUntil && user.premiumUntil > now),
    premiumUntil: user.premiumUntil?.toISOString() ?? null,
    adminNote: parsed.data.note?.trim() || undefined,
    payments: payments.map((p) => ({
      createdAt: p.createdAt.toISOString(),
      kind: p.kind,
      provider: p.provider,
      status: p.status,
      amountUsd: p.amountUsd,
      amountKes: p.amountKes,
      coinsGranted: p.coinsGranted,
      premiumDays: p.premiumDays,
      externalRef: p.externalRef,
    })),
    transactions: transactions.map((t) => ({
      createdAt: t.createdAt.toISOString(),
      type: t.type,
      description: t.description,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
    })),
  })

  if (!emailRes.ok) {
    return NextResponse.json(
      { error: emailRes.error ?? "Failed to send statement email" },
      { status: 500 }
    )
  }

  return NextResponse.json({
    ok: true,
    sentTo: user.email,
    counts: {
      payments: payments.length,
      transactions: transactions.length,
    },
  })
}
