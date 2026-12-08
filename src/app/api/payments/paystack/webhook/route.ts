import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"
import { verifyPaystackSignature } from "@/lib/payments/paystack"

export async function POST(req: Request) {
  const rawBody = await req.text()
  const sig = req.headers.get("x-paystack-signature")

  if (!verifyPaystackSignature(rawBody, sig)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
  }

  const event = JSON.parse(rawBody) as {
    event?: string
    data?: { reference?: string; status?: string }
  }

  if (event.event === "charge.success" && event.data?.reference) {
    const payment = await prisma.paymentTransaction.findFirst({
      where: { externalRef: event.data.reference },
    })
    if (payment) {
      await completePaymentTransaction(payment.id, {
        externalRef: event.data.reference,
        status: "COMPLETED",
      })
    }
  }

  return NextResponse.json({ ok: true })
}
