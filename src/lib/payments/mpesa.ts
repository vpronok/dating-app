export function isMpesaConfigured(): boolean {
  return Boolean(
    process.env.MPESA_CONSUMER_KEY &&
      process.env.MPESA_CONSUMER_SECRET &&
      process.env.MPESA_SHORTCODE &&
      process.env.MPESA_PASSKEY &&
      process.env.MPESA_CALLBACK_URL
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
    process.env.MPESA_TRANSACTION_TYPE === "CustomerBuyGoodsOnline"
      ? "CustomerBuyGoodsOnline"
      : "CustomerPayBillOnline"
  const shortcode = process.env.MPESA_SHORTCODE || null
  const partyB = process.env.MPESA_PARTY_B || shortcode
  return {
    configured: isMpesaConfigured(),
    env: process.env.MPESA_ENV === "production" ? "production" : "sandbox",
    transactionType,
    shortcode,
    partyB,
  }
}

function getDarajaBaseUrl() {
  return process.env.MPESA_ENV === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke"
}

function formatTimestamp(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(
    d.getHours()
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}`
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

  const baseUrl = getDarajaBaseUrl()
  const authHeader = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
  ).toString("base64")

  const tokenRes = await fetch(
    `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${authHeader}` } }
  )
  if (!tokenRes.ok) {
    return { ok: false, error: "Failed to authenticate with M-Pesa Daraja." }
  }
  const { access_token } = (await tokenRes.json()) as { access_token: string }

  const { transactionType, shortcode, partyB } = getMpesaMode()
  const passkey = process.env.MPESA_PASSKEY!
  const timestamp = formatTimestamp()
  const password = Buffer.from(`${shortcode!}${passkey}${timestamp}`).toString(
    "base64"
  )

  const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: transactionType,
      Amount: Math.max(1, Math.round(amountKes)),
      PartyA: phoneNumber,
      PartyB: partyB,
      PhoneNumber: phoneNumber,
      CallBackURL: process.env.MPESA_CALLBACK_URL!,
      AccountReference: accountRef.slice(0, 12),
      TransactionDesc: description.slice(0, 13),
    }),
  })

  const data = (await stkRes.json().catch(() => ({}))) as {
    CheckoutRequestID?: string
    CustomerMessage?: string
    errorMessage?: string
    ResponseDescription?: string
  }

  if (!stkRes.ok || !data.CheckoutRequestID) {
    return {
      ok: false,
      error:
        data.errorMessage ??
        data.ResponseDescription ??
        "M-Pesa STK Push request failed.",
    }
  }

  return {
    ok: true,
    checkoutRequestId: data.CheckoutRequestID,
    customerMessage:
      data.CustomerMessage ?? "Check your phone to enter your M-Pesa PIN.",
  }
}
