import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"

type DarajaCallbackBody = {
  Body?: {
    stkCallback?: {
      CheckoutRequestID?: string
      ResultCode?: number
      ResultDesc?: string
      CallbackMetadata?: {
        Item?: Array<{ Name: string; Value?: string | number }>
      }
    }
  }
}

export async function POST(req: Request) {
  const payload = (await req.json().catch(() => ({}))) as DarajaCallbackBody
  const cb = payload.Body?.stkCallback
  console.log("[M-Pesa Callback]", {
    checkoutRequestId: cb?.CheckoutRequestID,
    resultCode: cb?.ResultCode,
    resultDesc: cb?.ResultDesc,
  })
  if (!cb?.CheckoutRequestID) {
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Ignored" })
  }

  const payment = await prisma.paymentTransaction.findFirst({
    where: { externalRef: cb.CheckoutRequestID },
  })
  if (!payment) {
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Not found" })
  }

  if (cb.ResultCode === 0) {
    const receipt = cb.CallbackMetadata?.Item?.find(
      (i) => i.Name === "MpesaReceiptNumber"
    )?.Value
    await completePaymentTransaction(payment.id, {
      externalRef: receipt ? String(receipt) : cb.CheckoutRequestID,
      status: "COMPLETED",
    })
  } else {
    await prisma.paymentTransaction.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "FAILED",
        failureReason: cb.ResultDesc ?? "M-Pesa payment cancelled or failed",
      },
    })
  }

  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
}
