function envTrim(name: string): string {
  return (process.env[name] ?? "").trim()
}

export function isMpesaConfigured(): boolean {
  return Boolean(
    envTrim("MPESA_CONSUMER_KEY") &&
      envTrim("MPESA_CONSUMER_SECRET") &&
      envTrim("MPESA_SHORTCODE") &&
      envTrim("MPESA_PASSKEY") &&
      envTrim("MPESA_CALLBACK_URL")
  )
}

export function getMpesaMode(): {
  configured: boolean
  env: "sandbox" | "production"
  transactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline"
  shortcode: string | null
  partyB: string | null
} {
  const transactionType =
    envTrim("MPESA_TRANSACTION_TYPE") === "CustomerBuyGoodsOnline"
      ? "CustomerBuyGoodsOnline"
      : "CustomerPayBillOnline"
  const shortcode = envTrim("MPESA_SHORTCODE") || null
  const partyB = envTrim("MPESA_PARTY_B") || shortcode
  return {
    configured: isMpesaConfigured(),
    env: envTrim("MPESA_ENV") === "production" ? "production" : "sandbox",
    transactionType,
    shortcode,
    partyB,
  }
}

function getDarajaBaseUrl() {
  return envTrim("MPESA_ENV") === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke"
}

/**
 * Formats YYYYMMDDHHmmss in East Africa Time (Africa/Nairobi, UTC+3),
 * which Safaricom Daraja expects regardless of the VPS server timezone (usually UTC).
 */
function formatNairobiTimestamp(d = new Date()): string {
  const eat = new Date(d.getTime() + 3 * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${eat.getUTCFullYear()}${pad(eat.getUTCMonth() + 1)}${pad(
    eat.getUTCDate()
  )}${pad(eat.getUTCHours())}${pad(eat.getUTCMinutes())}${pad(
    eat.getUTCSeconds()
  )}`
}

async function getDarajaAccessToken(): Promise<
  { ok: true; token: string } | { ok: false; error: string }
> {
  const baseUrl = getDarajaBaseUrl()
  const key = envTrim("MPESA_CONSUMER_KEY")
  const secret = envTrim("MPESA_CONSUMER_SECRET")
  const authHeader = Buffer.from(`${key}:${secret}`).toString("base64")

  const tokenRes = await fetch(
    `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: { Authorization: `Basic ${authHeader}` },
      cache: "no-store",
    }
  )

  if (!tokenRes.ok) {
    const raw = await tokenRes.text().catch(() => "")
    console.error("[M-Pesa OAuth failed]", {
      env: getMpesaMode().env,
      status: tokenRes.status,
      body: raw.slice(0, 400),
    })
    return {
      ok: false,
      error: `M-Pesa Daraja authentication failed (${tokenRes.status}). Check MPESA_ENV, MPESA_CONSUMER_KEY, and MPESA_CONSUMER_SECRET.`,
    }
  }

  const data = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string
  }
  if (!data.access_token) {
    console.error("[M-Pesa OAuth missing token]", data)
    return { ok: false, error: "M-Pesa Daraja did not return an access token." }
  }

  return { ok: true, token: data.access_token }
}

export async function initiateMpesaStkPush({
  phoneNumber,
  amountKes,
  accountRef,
  description,
}: {
  phoneNumber: string
  amountKes: number
  accountRef: string
  description: string
}): Promise<
  | { ok: true; checkoutRequestId: string; customerMessage: string }
  | { ok: false; error: string }
> {
  if (!isMpesaConfigured()) {
    return { ok: false, error: "M-Pesa Daraja credentials are not configured." }
  }

  const tokenResult = await getDarajaAccessToken()
  if (!tokenResult.ok) return tokenResult

  const baseUrl = getDarajaBaseUrl()
  const { transactionType, shortcode, partyB } = getMpesaMode()
  const passkey = envTrim("MPESA_PASSKEY")
  const callbackUrl = envTrim("MPESA_CALLBACK_URL")
  const timestamp = formatNairobiTimestamp()
  const password = Buffer.from(`${shortcode!}${passkey}${timestamp}`).toString(
    "base64"
  )

  const payload = {
    BusinessShortCode: shortcode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: transactionType,
    Amount: Math.max(1, Math.round(amountKes)),
    PartyA: phoneNumber,
    PartyB: partyB,
    PhoneNumber: phoneNumber,
    CallBackURL: callbackUrl,
    AccountReference: accountRef.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "SparkLovo",
    TransactionDesc: description.slice(0, 13),
  }

  const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenResult.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  })

  const rawText = await stkRes.text().catch(() => "")
  let data: {
    CheckoutRequestID?: string
    CustomerMessage?: string
    ResponseCode?: string
    ResponseDescription?: string
    errorCode?: string
    errorMessage?: string
  } = {}
  try {
    data = JSON.parse(rawText)
  } catch {
    // non-JSON response
  }

  if (!stkRes.ok || !data.CheckoutRequestID || (data.ResponseCode && data.ResponseCode !== "0")) {
    console.error("[M-Pesa STK Push failed]", {
      env: getMpesaMode().env,
      transactionType,
      shortcode,
      partyB,
      callbackUrl,
      status: stkRes.status,
      response: rawText.slice(0, 500),
    })
    const detail =
      data.errorMessage ||
      data.ResponseDescription ||
      `Daraja returned HTTP ${stkRes.status}`
    return {
      ok: false,
      error: `M-Pesa STK Push failed: ${detail}`,
    }
  }

  return {
    ok: true,
    checkoutRequestId: data.CheckoutRequestID,
    customerMessage:
      data.CustomerMessage ?? "Check your phone to enter your M-Pesa PIN.",
  }
}

export async function queryMpesaStkStatus(checkoutRequestId: string): Promise<
  | { state: "COMPLETED"; resultDesc: string }
  | { state: "FAILED"; resultDesc: string }
  | { state: "PENDING"; resultDesc?: string }
> {
  if (!isMpesaConfigured()) return { state: "PENDING" }

  const tokenResult = await getDarajaAccessToken()
  if (!tokenResult.ok) return { state: "PENDING" }

  const baseUrl = getDarajaBaseUrl()
  const { shortcode } = getMpesaMode()
  const passkey = envTrim("MPESA_PASSKEY")
  const timestamp = formatNairobiTimestamp()
  const password = Buffer.from(`${shortcode!}${passkey}${timestamp}`).toString(
    "base64"
  )

  const res = await fetch(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenResult.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
    cache: "no-store",
  })

  const data = (await res.json().catch(() => ({}))) as {
    ResultCode?: string | number
    ResultDesc?: string
    errorCode?: string
    errorMessage?: string
  }

  // 500.001.1001 = "The transaction is being processed" -> still pending
  if (!res.ok) {
    return { state: "PENDING", resultDesc: data.errorMessage }
  }

  if (data.ResultCode === undefined || data.ResultCode === null) {
    return { state: "PENDING" }
  }

  const code = String(data.ResultCode).trim()
  const desc = (data.ResultDesc ?? "").trim()

  if (code === "0") {
    return {
      state: "COMPLETED",
      resultDesc: desc || "Payment confirmed by M-Pesa.",
    }
  }

  // Safaricom returns 4999 ("The transaction is still under processing") while the user
  // is still entering their PIN. Keep it PENDING until a terminal code or callback arrives.
  if (
    !code ||
    code === "4999" ||
    /still under processing|being processed/i.test(desc)
  ) {
    return { state: "PENDING", resultDesc: desc || undefined }
  }

  // Only treat known terminal Safaricom STK failure codes as FAILED
  const TERMINAL_FAILURE_CODES = new Set([
    "1",    // Insufficient funds
    "17",   // Internal / subscriber error
    "26",   // Traffic blocking
    "1001", // Unable to lock subscriber (another transaction in progress)
    "1019", // Transaction expired
    "1025", // Error sending push request
    "1032", // Request cancelled by user
    "1036", // Internal error
    "1037", // DS timeout user cannot be reached
    "2001", // Wrong initiator / PIN
    "2029", // Transaction failed
  ])

  if (TERMINAL_FAILURE_CODES.has(code)) {
    return {
      state: "FAILED",
      resultDesc: desc || "M-Pesa payment was cancelled or failed.",
    }
  }

  return { state: "PENDING", resultDesc: desc || undefined }
}
