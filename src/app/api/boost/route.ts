import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const userId = authUser.id
  const settings = await getAppSettings()
  const cost = settings.boostCoinCost
  const durationMinutes = settings.boostDurationMinutes

  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.user.findUnique({
      where: { id: userId },
      select: { coinBalance: true, boostedUntil: true },
    })
    if (!current) {
      return { ok: false as const, status: 404, error: "User not found" }
    }

    const now = new Date()
    if (current.boostedUntil && current.boostedUntil > now) {
      return {
        ok: false as const,
        status: 409,
        error: "Your profile boost is already active",
      }
    }

    if (cost > 0) {
      const updated = await tx.user.updateMany({
        where: { id: userId, coinBalance: { gte: cost } },
        data: { coinBalance: { decrement: cost } },
      })
      if (updated.count === 0) {
        return {
          ok: false as const,
          status: 402,
          error: `You need ${cost} coins to boost your profile`,
          code: "INSUFFICIENT_COINS",
          required: cost,
        }
      }
    }

    const boostedUntil = new Date(now.getTime() + durationMinutes * 60 * 1000)
    const after = await tx.user.update({
      where: { id: userId },
      data: { boostedUntil },
      select: { coinBalance: true, boostedUntil: true },
    })

    if (cost > 0) {
      await tx.coinTransaction.create({
        data: {
          userId,
          amount: -cost,
          balanceAfter: after.coinBalance,
          type: "BOOST_SPEND",
          description: `Profile Boost (${durationMinutes} min)`,
        },
      })
    }

    return {
      ok: true as const,
      boostedUntil: after.boostedUntil!.toISOString(),
      coinBalance: after.coinBalance,
    }
  })

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        code: "code" in result ? result.code : undefined,
        required: "required" in result ? result.required : undefined,
      },
      { status: result.status }
    )
  }

  return NextResponse.json(result)
}
