import crypto from "crypto"
import { prisma } from "@/lib/prisma"

let cachedToken: { token: string; expiresAt: number } | null = null

export function isFcmConfigured(): boolean {
  return Boolean(
    process.env.FCM_PROJECT_ID &&
      process.env.FCM_CLIENT_EMAIL &&
      process.env.FCM_PRIVATE_KEY
  )
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
}

async function getFcmAccessToken(): Promise<string | null> {
  if (!isFcmConfigured()) return null
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token
  }

  try {
    const privateKey = process.env
      .FCM_PRIVATE_KEY!.trim()
      .replace(/^["']|["']$/g, "")
      .replace(/\\n/g, "\n")
    const now = Math.floor(Date.now() / 1000)
    const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
    const claim = base64url(
      JSON.stringify({
        iss: process.env.FCM_CLIENT_EMAIL!.trim(),
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      })
    )

    const signer = crypto.createSign("RSA-SHA256")
    signer.update(`${header}.${claim}`)
    const assertion = `${header}.${claim}.${base64url(signer.sign(privateKey))}`

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    })
    if (!res.ok) {
      const errText = await res.text().catch(() => "")
      console.error("[FCM] OAuth token request failed:", res.status, errText)
      return null
    }
    const body = (await res.json()) as { access_token?: string; expires_in?: number }
    if (!body.access_token) return null

    cachedToken = {
      token: body.access_token,
      expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
    }
    return cachedToken.token
  } catch (err) {
    console.error("[FCM] Failed to mint OAuth access token:", err)
    return null
  }
}

export async function sendPushToUser(
  userId: string,
  payload: {
    title: string
    body: string
    data?: Record<string, string>
  }
) {
  if (!isFcmConfigured()) return

  const devices = await prisma.deviceToken.findMany({
    where: { userId },
    select: { id: true, token: true },
  })
  if (devices.length === 0) return

  const accessToken = await getFcmAccessToken()
  if (!accessToken) return

  const endpoint = `https://fcm.googleapis.com/v1/projects/${process.env.FCM_PROJECT_ID}/messages:send`

  await Promise.all(
    devices.map(async (device) => {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: device.token,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: payload.data ?? {},
              android: {
                priority: "high",
                notification: {
                  channel_id: "spark_default",
                },
              },
            },
          }),
        })
        if (!res.ok) {
          const text = await res.text().catch(() => "")
          console.error("[FCM] Push send failed:", res.status, text)
          if (
            (res.status === 404 || res.status === 400) &&
            (text.includes("UNREGISTERED") || text.includes("NOT_FOUND"))
          ) {
            await prisma.deviceToken
              .delete({ where: { id: device.id } })
              .catch(() => {})
          }
        }
      } catch {
        // non-blocking push delivery
      }
    })
  )
}
