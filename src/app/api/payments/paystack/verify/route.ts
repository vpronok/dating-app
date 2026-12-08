import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"
import { verifyPaystackTransaction } from "@/lib/payments/paystack"

export async function GET(req: Request) {
  const url = new URL(req.url)
  const reference = url.searchParams.get("reference") || url.searchParams.get("trxref")
  const origin = process.env.NEXT_PUBLIC_APP_URL || url.origin

  if (!reference) {
    return NextResponse.redirect(new URL("/wallet?payment=failed", origin))
  }

  const payment = await prisma.paymentTransaction.findFirst({
    where: { externalRef: reference },
  })
  if (!payment) {
    return NextResponse.redirect(new URL("/wallet?payment=failed", origin))
  }

  const verified = await verifyPaystackTransaction(reference)
  if (!verified.ok || verified.status !== "success") {
    await prisma.paymentTransaction.update({
      where: { id: payment.id },
      data: {
        status: "FAILED",
        failureReason: verified.ok
          ? `Paystack status: ${verified.status}`
          : verified.error,
      },
    })
    return NextResponse.redirect(new URL("/wallet?payment=failed", origin))
  }

  await completePaymentTransaction(payment.id, {
    externalRef: reference,
    status: "COMPLETED",
  })

  return NextResponse.redirect(new URL("/wallet?payment=success", origin))
}
