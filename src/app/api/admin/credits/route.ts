import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAdmin } from "@/lib/admin"
import { prisma } from "@/lib/prisma"

const schema = z.object({
  userId: z.string().min(1),
  action: z.enum(["GRANT_COINS", "DEDUCT_COINS", "GRANT_PREMIUM"]),
  coins: z.number().int().min(1).max(100000).optional(),
  premiumDays: z.number().int().min(1).max(365).optional(),
  reference: z.string().max(120).optional(),
  reason: z.string().min(2).max(300),
})

export async function POST(req: Request) {
  const admin = await requireAdmin()
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", issues: parsed.error.issues },
      { status: 400 }
    )
  }

  const { userId, action, coins, premiumDays, reference, reason } = parsed.data

  if ((action === "GRANT_COINS" || action === "DEDUCT_COINS") && !coins) {
    return NextResponse.json(
      { error: "Please enter a valid coin amount" },
      { status: 400 }
    )
  }

  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, coinBalance: true, premiumUntil: true },
    })
    if (!target) {
      return { ok: false as const, status: 404, error: "User not found" }
    }

    if (action === "GRANT_COINS") {
      const updated = await tx.user.update({
        where: { id: userId },
        data: { coinBalance: { increment: coins! } },
        select: { coinBalance: true },
      })
      const ledger = await tx.coinTransaction.create({
        data: {
          userId,
          amount: coins!,
          balanceAfter: updated.coinBalance,
          type: "ADMIN_CREDIT",
          description: reason.trim(),
          reference: reference?.trim() || null,
          grantedByAdminId: admin.userId,
        },
      })
      return { ok: true as const, coinBalance: updated.coinBalance, ledger }
    }

    if (action === "DEDUCT_COINS") {
      if (target.coinBalance < coins!) {
        return {
          ok: false as const,
          status: 400,
          error: `User only has ${target.coinBalance} coins.`,
        }
      }
      const updated = await tx.user.update({
        where: { id: userId },
        data: { coinBalance: { decrement: coins! } },
        select: { coinBalance: true },
      })
      const ledger = await tx.coinTransaction.create({
        data: {
          userId,
          amount: -coins!,
          balanceAfter: updated.coinBalance,
          type: "ADMIN_DEBIT",
          description: reason.trim(),
          reference: reference?.trim() || null,
          grantedByAdminId: admin.userId,
        },
      })
      return { ok: true as const, coinBalance: updated.coinBalance, ledger }
    }

    // GRANT_PREMIUM
    const days = premiumDays ?? 30
    const now = new Date()
    const base =
      target.premiumUntil && target.premiumUntil > now
        ? target.premiumUntil
        : now
    const nextPremiumUntil = new Date(
      base.getTime() + days * 24 * 60 * 60 * 1000
    )

    await tx.user.update({
      where: { id: userId },
      data: { premiumUntil: nextPremiumUntil },
    })

    const ledger = await tx.coinTransaction.create({
      data: {
        userId,
        amount: 0,
        balanceAfter: target.coinBalance,
        type: "ADMIN_CREDIT",
        description: `Granted ${days}d Premium: ${reason.trim()}`,
        reference: reference?.trim() || null,
        grantedByAdminId: admin.userId,
      },
    })

    return {
      ok: true as const,
      coinBalance: target.coinBalance,
      premiumUntil: nextPremiumUntil.toISOString(),
      ledger,
    }
  })

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return NextResponse.json(result)
}
