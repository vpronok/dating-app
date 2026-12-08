import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthUser } from "@/lib/mobile-auth"
import { getAppSettings } from "@/lib/app-settings"
import { isSandboxPaymentsEnabled } from "@/lib/monetization"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"
import {
  findGooglePlayProduct,
  verifyGooglePlayPurchase,
} from "@/lib/payments/google-play"

const schema = z.object({
  productId: z.string().min(1),
  purchaseToken: z.string().min(8).max(512),
  orderId: z.string().max(128).optional(),
})

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Google Play purchase payload" },
      { status: 400 }
    )
  }

  const { productId, purchaseToken } = parsed.data
  const product = findGooglePlayProduct(productId)
  if (!product) {
    return NextResponse.json(
      { error: `Unknown Google Play productId: ${productId}` },
      { status: 400 }
    )
  }

  // Idempotency & replay guard on purchaseToken
  const existing = await prisma.paymentTransaction.findFirst({
    where: { provider: "GOOGLE_PLAY", externalRef: purchaseToken },
  })
  if (existing) {
    if (existing.userId !== authUser.id) {
      return NextResponse.json(
        { error: "This purchase token has already been redeemed" },
        { status: 409 }
      )
    }
    if (
      existing.status === "COMPLETED" ||
      existing.status === "MANUALLY_CREDITED"
    ) {
      const user = await prisma.user.findUnique({
        where: { id: authUser.id },
        select: { coinBalance: true, premiumUntil: true },
      })
      return NextResponse.json({
        ok: true,
        alreadyFulfilled: true,
        payment: existing,
        coinBalance: user?.coinBalance ?? 0,
        premiumUntil: user?.premiumUntil?.toISOString() ?? null,
      })
    }
  }

  const sandboxAllowed = isSandboxPaymentsEnabled()
  const isSandboxToken = sandboxAllowed && purchaseToken.startsWith("sandbox_")

  if (!isSandboxToken) {
    const verification = await verifyGooglePlayPurchase({
      product,
      purchaseToken,
    })
    if (!verification.ok) {
      return NextResponse.json({ error: verification.error }, { status: 400 })
    }
  }

  const settings = await getAppSettings()
  const amountUsd =
    product.kind === "PREMIUM_MONTHLY"
      ? settings.premiumMonthlyPriceUsd
      : product.amountUsd

  const payment =
    existing ??
    (await prisma.paymentTransaction.create({
      data: {
        userId: authUser.id,
        kind: product.kind,
        provider: "GOOGLE_PLAY",
        status: "PENDING",
        amountUsd,
        coinsGranted: product.coins,
        premiumDays: product.premiumDays,
        externalRef: purchaseToken,
      },
    }))

  const fulfilled = await completePaymentTransaction(payment.id, {
    externalRef: purchaseToken,
    status: "COMPLETED",
  })

  if (!fulfilled.ok) {
    return NextResponse.json({ error: fulfilled.error }, { status: 500 })
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { coinBalance: true, premiumUntil: true },
  })

  return NextResponse.json({
    ok: true,
    alreadyFulfilled: fulfilled.alreadyCompleted,
    payment: fulfilled.payment,
    coinBalance: user?.coinBalance ?? 0,
    premiumUntil: user?.premiumUntil?.toISOString() ?? null,
  })
}
