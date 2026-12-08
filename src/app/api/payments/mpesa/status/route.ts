import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"
import { isMpesaConfigured, queryMpesaStkStatus } from "@/lib/payments/mpesa"

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const paymentId = searchParams.get("paymentId")?.trim()
  if (!paymentId) {
    return NextResponse.json({ error: "Missing paymentId" }, { status: 400 })
  }

  const payment = await prisma.paymentTransaction.findFirst({
    where: { id: paymentId, userId: authUser.id },
  })
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 })
  }

  if (payment.status === "COMPLETED") {
    return NextResponse.json({
      status: "COMPLETED",
      message:
        payment.kind === "COIN_TOPUP"
          ? `Payment confirmed! Added ${payment.coinsGranted} coins to your wallet.`
          : "Payment confirmed! Monthly Premium is now active for 30 days.",
      payment,
    })
  }

  if (payment.status === "FAILED") {
    return NextResponse.json({
      status: "FAILED",
      message: payment.failureReason ?? "M-Pesa payment failed or was cancelled.",
      payment,
    })
  }

  // Still PENDING: if it has a Daraja CheckoutRequestID and is >= 4s old,
  // actively query Daraja STK Push Query as fallback alongside callback delivery.
  const ageMs = Date.now() - new Date(payment.createdAt).getTime()
  if (
    payment.provider === "MPESA_STK" &&
    payment.externalRef &&
    isMpesaConfigured() &&
    ageMs >= 4000
  ) {
    const queryRes = await queryMpesaStkStatus(payment.externalRef)
    if (queryRes.state === "COMPLETED") {
      const done = await completePaymentTransaction(payment.id, {
        externalRef: payment.externalRef,
        status: "COMPLETED",
      })
      if (done.ok) {
        return NextResponse.json({
          status: "COMPLETED",
          message:
            payment.kind === "COIN_TOPUP"
              ? `Payment confirmed! Added ${payment.coinsGranted} coins to your wallet.`
              : "Payment confirmed! Monthly Premium is now active for 30 days.",
          payment: done.payment,
        })
      }
    } else if (queryRes.state === "FAILED") {
      const updated = await prisma.paymentTransaction.update({
        where: { id: payment.id },
        data: { status: "FAILED", failureReason: queryRes.resultDesc },
      })
      return NextResponse.json({
        status: "FAILED",
        message: queryRes.resultDesc,
        payment: updated,
      })
    }
  }

  return NextResponse.json({
    status: "PENDING",
    message: "Waiting for M-Pesa confirmation on your phone…",
    payment,
  })
}
