import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"
import { verifyHashbackWebhookSignature } from "@/lib/payments/mpesa"

type HashbackWebhookBody = {
  event?: string
  status?: string
  TransactionStatus?: string
  ResponseCode?: number | string
  ResponseDescription?: string
  ResultCode?: number | string
  ResultDesc?: string
  MerchantRequestID?: string
  CheckoutRequestID?: string
  checkout_id?: string
  checkoutid?: string
  TransactionID?: string
  TransactionReceipt?: string
  MpesaReceiptNumber?: string
  reference?: string
  Body?: {
    stkCallback?: {
      CheckoutRequestID?: string
      ResultCode?: number | string
      ResultDesc?: string
      CallbackMetadata?: {
        Item?: Array<{ Name: string; Value?: string | number }>
      }
    }
  }
}

export async function POST(req: Request) {
  const rawBody = await req.text()
  const signature = req.headers.get("x-hashpay-signature")

  if (!verifyHashbackWebhookSignature(rawBody, signature)) {
    console.warn("[Hashback Webhook] Invalid X-Hashpay-Signature rejected")
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
  }

  let payload: HashbackWebhookBody = {}
  try {
    payload = JSON.parse(rawBody) as HashbackWebhookBody
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const stk = payload.Body?.stkCallback
  const checkoutId =
    payload.CheckoutRequestID ||
    payload.checkout_id ||
    payload.checkoutid ||
    stk?.CheckoutRequestID ||
    ""

  const eventName = (payload.event ?? "").trim().toLowerCase()
  const statusStr = String(
    payload.status || payload.TransactionStatus || ""
  )
    .trim()
    .toUpperCase()

  const rawCode =
    stk?.ResultCode !== undefined
      ? String(stk.ResultCode).trim()
      : payload.ResultCode !== undefined
        ? String(payload.ResultCode).trim()
        : payload.ResponseCode !== undefined
          ? String(payload.ResponseCode).trim()
          : ""

  const desc =
    stk?.ResultDesc ||
    payload.ResultDesc ||
    payload.ResponseDescription ||
    ""

  const receiptFromStk = stk?.CallbackMetadata?.Item?.find(
    (i) => i.Name === "MpesaReceiptNumber"
  )?.Value
  const receipt =
    payload.TransactionID ||
    payload.TransactionReceipt ||
    payload.MpesaReceiptNumber ||
    (receiptFromStk ? String(receiptFromStk) : undefined)

  console.log("[Hashback M-Pesa Webhook]", {
    event: eventName || undefined,
    checkoutId,
    code: rawCode,
    status: statusStr || undefined,
    receipt: receipt || undefined,
    desc,
  })

  if (!checkoutId) {
    return NextResponse.json({ ok: true, message: "Ignored (no checkoutId)" })
  }

  const payment = await prisma.paymentTransaction.findFirst({
    where: { externalRef: checkoutId },
  })
  if (!payment) {
    return NextResponse.json({ ok: true, message: "Transaction not found" })
  }

  const isSuccess =
    eventName === "payment.success" ||
    statusStr === "COMPLETED" ||
    statusStr === "SUCCESS" ||
    statusStr === "SUCCESSFUL" ||
    statusStr === "PAID" ||
    rawCode === "0"

  const isFailed =
    !isSuccess &&
    (eventName === "payment.failed" ||
      eventName === "payment.cancelled" ||
      eventName === "payment.canceled" ||
      statusStr === "FAILED" ||
      statusStr === "CANCELLED" ||
      statusStr === "CANCELED" ||
      statusStr === "EXPIRED" ||
      (rawCode !== "" && rawCode !== "0" && rawCode !== "4999"))

  if (isSuccess) {
    await completePaymentTransaction(payment.id, {
      externalRef: receipt ? String(receipt) : checkoutId,
      status: "COMPLETED",
    })
  } else if (isFailed) {
    await prisma.paymentTransaction.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "FAILED",
        failureReason: desc || "M-Pesa payment cancelled or failed",
      },
    })
  }

  return NextResponse.json({ ok: true, ResultCode: 0, ResultDesc: "Accepted" })
}
