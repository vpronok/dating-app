import { createHmac, timingSafeEqual } from "crypto"

function envTrim(name: string): string {
  return (process.env[name] ?? "").trim()
}

function getHashbackBaseUrl(): string {
  return (envTrim("HASHBACK_BASE_URL") || "https://api.hashback.co.ke").replace(
    /\/+$/,
    ""
  )
}

export function isMpesaConfigured(): boolean {
  return Boolean(envTrim("HASHBACK_API_KEY") && envTrim("HASHBACK_ACCOUNT_ID"))
}

export function getMpesaMode(): {
  configured: boolean
  provider: "hashback"
  accountId: string | null
  webhookSecretConfigured: boolean
} {
  return {
    configured: isMpesaConfigured(),
    provider: "hashback",
    accountId: envTrim("HASHBACK_ACCOUNT_ID") || null,
    webhookSecretConfigured: Boolean(envTrim("HASHBACK_WEBHOOK_SECRET")),
  }
}

/**
 * Verifies the `X-Hashpay-Signature` HMAC-SHA256 header against the raw request body
 * using HASHBACK_WEBHOOK_SECRET. If no secret is configured, returns true so initial
 * setup can still receive webhooks while warning in logs.
 */
export function verifyHashbackWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const secret = envTrim("HASHBACK_WEBHOOK_SECRET")
  if (!secret) {
    return true
  }
  if (!signatureHeader) return false

  const cleaned = signatureHeader.trim().replace(/^sha256=/i, "")
  const expected = createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex")

  try {
    const a = Buffer.from(cleaned, "hex")
    const b = Buffer.from(expected, "hex")
    if (a.length === b.length && a.length > 0) {
      return timingSafeEqual(a, b)
    }
  } catch {
    // fall through to utf8 comparison
  }

  const aUtf8 = Buffer.from(cleaned, "utf8")
  const bUtf8 = Buffer.from(expected, "utf8")
  return aUtf8.length === bUtf8.length && timingSafeEqual(aUtf8, bUtf8)
}

export async function initiateMpesaStkPush({
  phoneNumber,
  amountKes,
  accountRef,
}: {
  phoneNumber: string
  amountKes: number
  accountRef: string
  description?: string
}): Promise<
  | { ok: true; checkoutRequestId: string; customerMessage: string }
  | { ok: false; error: string }
> {
  if (!isMpesaConfigured()) {
    return {
      ok: false,
      error: "Hashback M-Pesa credentials (HASHBACK_API_KEY, HASHBACK_ACCOUNT_ID) are not configured.",
    }
  }

  const baseUrl = getHashbackBaseUrl()
  const payload = {
    api_key: envTrim("HASHBACK_API_KEY"),
    account_id: envTrim("HASHBACK_ACCOUNT_ID"),
    amount: String(Math.max(1, Math.round(amountKes))),
    msisdn: phoneNumber,
    reference:
      accountRef.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "SparkLovo",
  }

  let stkRes: Response
  try {
    stkRes = await fetch(`${baseUrl}/initiatestk`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    })
  } catch (err) {
    console.error("[Hashback STK Push network error]", err)
    return {
      ok: false,
      error: "Could not reach Hashback M-Pesa gateway. Please try again.",
    }
  }

  const rawText = await stkRes.text().catch(() => "")
  let data: {
    success?: boolean
    message?: string
    error?: string
    checkout_id?: string
    checkoutid?: string
    CheckoutRequestID?: string
    ResponseCode?: string | number
    ResponseDescription?: string
    CustomerMessage?: string
  } = {}
  try {
    data = JSON.parse(rawText)
  } catch {
    // non-JSON response
  }

  const checkoutId =
    data.checkout_id || data.CheckoutRequestID || data.checkoutid || ""
  const responseCode =
    data.ResponseCode !== undefined && data.ResponseCode !== null
      ? String(data.ResponseCode).trim()
      : ""
  const explicitlyFailed =
    data.success === false || (responseCode !== "" && responseCode !== "0")

  if (!stkRes.ok || !checkoutId || explicitlyFailed) {
    console.error("[Hashback STK Push failed]", {
      status: stkRes.status,
      accountId: payload.account_id,
      amount: payload.amount,
      reference: payload.reference,
      response: rawText.slice(0, 500),
    })
    const detail =
      data.error ||
      data.message ||
      data.ResponseDescription ||
      `Hashback returned HTTP ${stkRes.status}`
    return {
      ok: false,
      error: `M-Pesa prompt failed: ${detail}`,
    }
  }

  return {
    ok: true,
    checkoutRequestId: String(checkoutId),
    customerMessage:
      data.CustomerMessage ||
      data.message ||
      "Check your phone and enter your M-Pesa PIN to complete payment.",
  }
}

export async function queryMpesaStkStatus(checkoutRequestId: string): Promise<
  | { state: "COMPLETED"; resultDesc: string; receipt?: string }
  | { state: "FAILED"; resultDesc: string }
  | { state: "PENDING"; resultDesc?: string }
> {
  if (!isMpesaConfigured()) return { state: "PENDING" }

  const baseUrl = getHashbackBaseUrl()
  let res: Response
  try {
    res = await fetch(`${baseUrl}/transactionstatus`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        api_key: envTrim("HASHBACK_API_KEY"),
        account_id: envTrim("HASHBACK_ACCOUNT_ID"),
        checkoutid: checkoutRequestId,
      }),
      cache: "no-store",
    })
  } catch {
    return { state: "PENDING" }
  }

  const rawText = await res.text().catch(() => "")
  let data: {
    ResultCode?: string | number
    ResultDesc?: string
    ResponseCode?: string | number
    ResponseDescription?: string
    status?: string
    TransactionStatus?: string
    TransactionID?: string
    TransactionReceipt?: string
    MpesaReceiptNumber?: string
    message?: string
    error?: string
  } = {}
  try {
    data = JSON.parse(rawText)
  } catch {
    return { state: "PENDING" }
  }

  if (!res.ok) {
    return { state: "PENDING", resultDesc: data.error || data.message }
  }

  const receipt =
    data.TransactionID ||
    data.TransactionReceipt ||
    data.MpesaReceiptNumber ||
    undefined
  const statusStr = String(data.status || data.TransactionStatus || "")
    .trim()
    .toUpperCase()
  const desc = (
    data.ResultDesc ||
    data.ResponseDescription ||
    data.message ||
    ""
  ).trim()

  const rawCode =
    data.ResultCode !== undefined && data.ResultCode !== null
      ? String(data.ResultCode).trim()
      : data.ResponseCode !== undefined && data.ResponseCode !== null
        ? String(data.ResponseCode).trim()
        : ""

  // Pending / in-progress states
  if (
    statusStr === "PENDING" ||
    statusStr === "PROCESSING" ||
    rawCode === "4999" ||
    /still under processing|being processed|pending/i.test(desc)
  ) {
    return { state: "PENDING", resultDesc: desc || undefined }
  }

  // Confirmed completion
  if (
    statusStr === "COMPLETED" ||
    statusStr === "SUCCESS" ||
    statusStr === "SUCCESSFUL" ||
    statusStr === "PAID" ||
    (rawCode === "0" && (Boolean(receipt) || data.ResultCode !== undefined))
  ) {
    return {
      state: "COMPLETED",
      resultDesc: desc || "Payment confirmed by M-Pesa.",
      receipt: receipt ? String(receipt) : undefined,
    }
  }

  // Known terminal failure statuses / codes
  const TERMINAL_FAILURE_CODES = new Set([
    "1",    // Insufficient funds
    "17",   // Internal / subscriber error
    "26",   // Traffic blocking
    "1001", // Unable to lock subscriber
    "1019", // Transaction expired
    "1025", // Error sending push request
    "1032", // Request cancelled by user
    "1036", // Internal error
    "1037", // DS timeout user cannot be reached
    "2001", // Wrong initiator / PIN
    "2029", // Transaction failed
  ])

  if (
    statusStr === "FAILED" ||
    statusStr === "CANCELLED" ||
    statusStr === "CANCELED" ||
    statusStr === "EXPIRED" ||
    statusStr === "REJECTED" ||
    TERMINAL_FAILURE_CODES.has(rawCode)
  ) {
    return {
      state: "FAILED",
      resultDesc: desc || "M-Pesa payment was cancelled or failed.",
    }
  }

  return { state: "PENDING", resultDesc: desc || undefined }
}
