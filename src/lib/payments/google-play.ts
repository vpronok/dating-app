import crypto from "crypto"

export type GooglePlayProduct = {
  productId: string
  productType: "inapp" | "subs"
  kind: "COIN_TOPUP" | "PREMIUM_MONTHLY"
  title: string
  amountUsd: number
  coins: number
  premiumDays: number
}

export const GOOGLE_PLAY_PRODUCTS: readonly GooglePlayProduct[] = [
  {
    productId: "spark_coins_10",
    productType: "inapp",
    kind: "COIN_TOPUP",
    title: "10 Coins",
    amountUsd: 1.5,
    coins: 10,
    premiumDays: 0,
  },
  {
    productId: "spark_coins_33",
    productType: "inapp",
    kind: "COIN_TOPUP",
    title: "33 Coins",
    amountUsd: 5.0,
    coins: 33,
    premiumDays: 0,
  },
  {
    productId: "spark_coins_100",
    productType: "inapp",
    kind: "COIN_TOPUP",
    title: "100 Coins",
    amountUsd: 10.0,
    coins: 100,
    premiumDays: 0,
  },
  {
    productId: "spark_coins_150",
    productType: "inapp",
    kind: "COIN_TOPUP",
    title: "150 Coins",
    amountUsd: 15.0,
    coins: 150,
    premiumDays: 0,
  },
  {
    productId: "spark_coins_333",
    productType: "inapp",
    kind: "COIN_TOPUP",
    title: "333 Coins",
    amountUsd: 20.0,
    coins: 333,
    premiumDays: 0,
  },
  {
    productId: "spark_coins_416",
    productType: "inapp",
    kind: "COIN_TOPUP",
    title: "416 Coins",
    amountUsd: 25.0,
    coins: 416,
    premiumDays: 0,
  },
  {
    productId: "spark_premium_monthly",
    productType: "subs",
    kind: "PREMIUM_MONTHLY",
    title: "Monthly Premium (30 Days)",
    amountUsd: 9.99,
    coins: 0,
    premiumDays: 30,
  },
] as const

export function findGooglePlayProduct(
  productId: string
): GooglePlayProduct | undefined {
  return GOOGLE_PLAY_PRODUCTS.find((p) => p.productId === productId)
}

export function isGooglePlayConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_PLAY_PACKAGE_NAME &&
      process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_PLAY_PRIVATE_KEY
  )
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
}

async function getGoogleAccessToken(
  clientEmail: string,
  privateKeyRaw: string,
  scope: string
): Promise<string | null> {
  const privateKey = privateKeyRaw.replace(/\\n/g, "\n")
  const now = Math.floor(Date.now() / 1000)

  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const claim = base64url(
    JSON.stringify({
      iss: clientEmail,
      scope,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  )

  const signer = crypto.createSign("RSA-SHA256")
  signer.update(`${header}.${claim}`)
  const signature = base64url(signer.sign(privateKey))
  const assertion = `${header}.${claim}.${signature}`

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  })
  if (!res.ok) return null
  const data = (await res.json()) as { access_token?: string }
  return data.access_token ?? null
}

export async function verifyGooglePlayPurchase({
  product,
  purchaseToken,
}: {
  product: GooglePlayProduct
  purchaseToken: string
}): Promise<
  | { ok: true; orderId?: string }
  | { ok: false; error: string }
> {
  if (!isGooglePlayConfigured()) {
    return {
      ok: false,
      error: "Google Play Developer API credentials are not configured.",
    }
  }

  const accessToken = await getGoogleAccessToken(
    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL!,
    process.env.GOOGLE_PLAY_PRIVATE_KEY!,
    "https://www.googleapis.com/auth/androidpublisher"
  )
  if (!accessToken) {
    return { ok: false, error: "Failed to authenticate with Google Play API." }
  }

  const pkg = encodeURIComponent(process.env.GOOGLE_PLAY_PACKAGE_NAME!)
  const token = encodeURIComponent(purchaseToken)

  if (product.productType === "inapp") {
    const pid = encodeURIComponent(product.productId)
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/products/${pid}/tokens/${token}`
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const body = (await res.json().catch(() => ({}))) as {
      purchaseState?: number
      orderId?: string
      error?: { message?: string }
    }
    if (!res.ok) {
      return {
        ok: false,
        error: body.error?.message ?? "Google Play verification failed.",
      }
    }
    // purchaseState: 0 = Purchased, 1 = Canceled, 2 = Pending
    if (body.purchaseState !== 0) {
      return {
        ok: false,
        error: "Google Play purchase is not in a completed state.",
      }
    }
    return { ok: true, orderId: body.orderId }
  }

  // Subscription (subscriptionsv2)
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptionsv2/tokens/${token}`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const body = (await res.json().catch(() => ({}))) as {
    subscriptionState?: string
    latestOrderId?: string
    error?: { message?: string }
  }
  if (!res.ok) {
    return {
      ok: false,
      error: body.error?.message ?? "Google Play subscription verification failed.",
    }
  }
  const activeStates = new Set([
    "SUBSCRIPTION_STATE_ACTIVE",
    "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
  ])
  if (!body.subscriptionState || !activeStates.has(body.subscriptionState)) {
    return {
      ok: false,
      error: `Subscription is not active (${body.subscriptionState ?? "unknown"}).`,
    }
  }
  return { ok: true, orderId: body.latestOrderId }
}
