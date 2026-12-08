import crypto from "crypto"

export function isPaystackConfigured(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY)
}

export function getPaystackMode(): {
  configured: boolean
  mode: "test" | "live" | "unconfigured"
  currency: string
} {
  const key = process.env.PAYSTACK_SECRET_KEY ?? ""
  const currency = (process.env.PAYSTACK_CURRENCY || "KES").toUpperCase()
  if (!key) return { configured: false, mode: "unconfigured", currency }
  return {
    configured: true,
    mode: key.startsWith("sk_live_") ? "live" : "test",
    currency,
  }
}

export async function initializePaystackTransaction({
  email,
  amountKes,
  amountUsd,
  reference,
  callbackUrl,
  metadata,
}: {
  email: string
  amountKes: number
  amountUsd: number
  reference: string
  callbackUrl: string
  metadata?: Record<string, unknown>
}): Promise<
  | { ok: true; authorizationUrl: string; reference: string }
  | { ok: false; error: string }
> {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) {
    return { ok: false, error: "PAYSTACK_SECRET_KEY is not configured." }
  }

  const currency = (process.env.PAYSTACK_CURRENCY || "KES").toUpperCase()
  const minorUnits =
    currency === "USD"
      ? Math.round(amountUsd * 100)
      : Math.max(100, Math.round(amountKes * 100))

  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: minorUnits,
      currency,
      reference,
      callback_url: callbackUrl,
      metadata,
    }),
  })

  const body = (await res.json().catch(() => ({}))) as {
    status?: boolean
    message?: string
    data?: { authorization_url?: string; reference?: string }
  }

  if (!res.ok || !body.status || !body.data?.authorization_url) {
    return {
      ok: false,
      error: body.message ?? "Could not initialize Paystack checkout.",
    }
  }

  return {
    ok: true,
    authorizationUrl: body.data.authorization_url,
    reference: body.data.reference ?? reference,
  }
}

export async function verifyPaystackTransaction(reference: string): Promise<
  | { ok: true; status: string; amount: number; currency: string }
  | { ok: false; error: string }
> {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) {
    return { ok: false, error: "PAYSTACK_SECRET_KEY is not configured." }
  }

  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${secret}` },
    }
  )
  const body = (await res.json().catch(() => ({}))) as {
    status?: boolean
    message?: string
    data?: { status?: string; amount?: number; currency?: string }
  }

  if (!res.ok || !body.status || !body.data) {
    return { ok: false, error: body.message ?? "Verification failed" }
  }

  return {
    ok: true,
    status: body.data.status ?? "unknown",
    amount: body.data.amount ?? 0,
    currency: body.data.currency ?? "KES",
  }
}

export function verifyPaystackSignature(
  rawBody: string,
  signature: string | null
): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret || !signature) return false
  const hash = crypto
    .createHmac("sha512", secret)
    .update(rawBody)
    .digest("hex")
  return hash === signature
}
