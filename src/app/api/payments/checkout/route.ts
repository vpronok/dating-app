import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { isKenyaCountry } from "@/lib/countries"
import {
  calculateCoinPurchase,
  isSandboxPaymentsEnabled,
  normalizeKenyanPhone,
} from "@/lib/monetization"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"
import { initiateMpesaStkPush, isMpesaConfigured } from "@/lib/payments/mpesa"
import {
  initializePaystackTransaction,
  isPaystackConfigured,
} from "@/lib/payments/paystack"

const schema = z.object({
  kind: z.enum(["COIN_TOPUP", "PREMIUM_MONTHLY"]),
  amountUsd: z.number().optional(),
  method: z.enum(["MPESA_STK", "CARD", "SANDBOX"]),
  phoneNumber: z.string().optional(),
  simulateInstant: z.boolean().optional(),
})

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const userId = authUser.id

  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid checkout request" }, { status: 400 })
  }

  const { kind, method, simulateInstant } = parsed.data
  const settings = await getAppSettings()
  const sandboxAllowed = isSandboxPaymentsEnabled()

  if (method === "SANDBOX" && !sandboxAllowed) {
    return NextResponse.json(
      { error: "Sandbox checkout is disabled in production" },
      { status: 403 }
    )
  }

  let amountUsd: number
  let coinsGranted = 0
  let premiumDays = 0

  if (kind === "COIN_TOPUP") {
    const quote = calculateCoinPurchase(parsed.data.amountUsd ?? 0)
    if (!quote) {
      return NextResponse.json(
        { error: "Recharge amount must be between $1.50 and $25.00" },
        { status: 400 }
      )
    }
    amountUsd = quote.amountUsd
    coinsGranted = quote.coins
  } else {
    amountUsd = settings.premiumMonthlyPriceUsd
    premiumDays = 30
  }

  const amountKes = Math.max(1, Math.round(amountUsd * settings.usdToKesRate))

  let normalizedPhone: string | null = null
  if (method === "MPESA_STK") {
    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { country: true },
    })
    if (!isKenyaCountry(profile?.country)) {
      return NextResponse.json(
        {
          error:
            "M-Pesa is only available for users whose country is set to Kenya in their profile.",
        },
        { status: 403 }
      )
    }
    normalizedPhone = normalizeKenyanPhone(parsed.data.phoneNumber ?? "")
    if (!normalizedPhone) {
      return NextResponse.json(
        { error: "Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678)" },
        { status: 400 }
      )
    }
  }

  // Create pending payment record first for auditability
  const payment = await prisma.paymentTransaction.create({
    data: {
      userId,
      kind,
      provider: method,
      status: "PENDING",
      amountUsd,
      amountKes: method === "MPESA_STK" ? amountKes : null,
      coinsGranted,
      premiumDays,
      phoneNumber: normalizedPhone,
    },
  })

  // Instant sandbox completion (for Dev Sandbox button or simulated M-Pesa/Card in local dev)
  if (method === "SANDBOX" || (sandboxAllowed && simulateInstant)) {
    const ref = `SBX-${payment.id.slice(0, 8).toUpperCase()}`
    const result = await completePaymentTransaction(payment.id, {
      externalRef: ref,
      status: "COMPLETED",
    })
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 500 })
    }
    return NextResponse.json({
      status: "COMPLETED",
      payment: result.payment,
      message:
        kind === "COIN_TOPUP"
          ? `Added ${coinsGranted} coins to your wallet!`
          : "Monthly Premium is now active for 30 days!",
    })
  }

  // Live M-Pesa STK Push
  if (method === "MPESA_STK") {
    if (isMpesaConfigured()) {
      const stk = await initiateMpesaStkPush({
        phoneNumber: normalizedPhone!,
        amountKes,
        accountRef: `SPK${payment.id.slice(0, 8).toUpperCase()}`,
        description: kind === "COIN_TOPUP" ? "SparkLovo" : "SparkLovo Pro",
      })
      if (!stk.ok) {
        await prisma.paymentTransaction.update({
          where: { id: payment.id },
          data: { status: "FAILED", failureReason: stk.error },
        })
        return NextResponse.json({ error: stk.error }, { status: 502 })
      }

      const updated = await prisma.paymentTransaction.update({
        where: { id: payment.id },
        data: { externalRef: stk.checkoutRequestId },
      })
      return NextResponse.json({
        status: "PENDING",
        payment: updated,
        message: stk.customerMessage,
      })
    }

    // Hashback keys not configured yet: leave PENDING so admin manual verification can also be tested
    return NextResponse.json({
      status: "PENDING",
      payment,
      message: `M-Pesa request recorded (KES ${amountKes.toLocaleString()}). Hashback API keys aren't configured yet — add HASHBACK_API_KEY and HASHBACK_ACCOUNT_ID in .env or verify & credit this payment from /admin/monetization.`,
    })
  }

  // Card / Paystack checkout
  if (isPaystackConfigured()) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    })
    const ref = `SPK-${payment.id.replace(/-/g, "").slice(0, 14).toUpperCase()}`
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin
    const callbackUrl = `${origin}/api/payments/paystack/verify`

    await prisma.paymentTransaction.update({
      where: { id: payment.id },
      data: { externalRef: ref, amountKes },
    })

    const init = await initializePaystackTransaction({
      email: user?.email ?? "customer@sparklovo.com",
      amountKes,
      amountUsd,
      reference: ref,
      callbackUrl,
      metadata: { paymentId: payment.id, userId, kind, coinsGranted, premiumDays },
    })

    if (!init.ok) {
      await prisma.paymentTransaction.update({
        where: { id: payment.id },
        data: { status: "FAILED", failureReason: init.error },
      })
      return NextResponse.json({ error: init.error }, { status: 502 })
    }

    return NextResponse.json({
      status: "REDIRECT",
      authorizationUrl: init.authorizationUrl,
      payment: { ...payment, externalRef: init.reference },
      message: "Redirecting to Paystack checkout…",
    })
  }

  return NextResponse.json({
    status: "PENDING",
    payment,
    message:
      "Card checkout recorded as pending. Add PAYSTACK_SECRET_KEY in .env for live/test Paystack checkout, or use Dev Sandbox instant mode.",
  })
}
