import crypto from "crypto"

let cachedToken = null

export function isFcmConfigured() {
  return Boolean(
    process.env.FCM_PROJECT_ID &&
      process.env.FCM_CLIENT_EMAIL &&
      process.env.FCM_PRIVATE_KEY
  )
}

function base64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
}

async function getFcmAccessToken() {
  if (!isFcmConfigured()) return null
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token
  }

  try {
    const privateKey = process.env.FCM_PRIVATE_KEY
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/\\n/g, "\n")
    const now = Math.floor(Date.now() / 1000)
    const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
    const claim = base64url(
      JSON.stringify({
        iss: process.env.FCM_CLIENT_EMAIL.trim(),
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
    const body = await res.json()
    if (!body.access_token) {
      console.error("[FCM] OAuth token response missing access_token")
      return null
    }

    cachedToken = {
      token: body.access_token,
      expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
    }
    return cachedToken.token
  } catch (err) {
    console.error("[FCM] Failed to mint OAuth access token:", err?.message || err)
    return null
  }
}

export async function sendOfflineMessagePush(pool, {
  recipientId,
  senderName,
  conversationId,
  preview,
}) {
  if (!isFcmConfigured()) return
  try {
    const { rows: devices } = await pool.query(
      `SELECT id, token FROM "DeviceToken" WHERE "userId" = $1`,
      [recipientId]
    )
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
                  title: senderName || "New message",
                  body: preview,
                },
                data: {
                  type: "NEW_MESSAGE",
                  conversationId,
                  title: senderName || "New message",
                  body: preview,
                },
                android: {
                  priority: "high",
                  notification: {
                    channel_id: "spark_messages",
                    tag: conversationId,
                  },
                },
              },
            }),
          })
          if (!res.ok) {
            const text = await res.text().catch(() => "")
            console.error("[FCM] Message push failed:", res.status, text)
            if (
              (res.status === 404 || res.status === 400) &&
              (text.includes("UNREGISTERED") || text.includes("NOT_FOUND"))
            ) {
              await pool.query(`DELETE FROM "DeviceToken" WHERE id = $1`, [
                device.id,
              ])
            }
          }
        } catch (err) {
          console.error("[FCM] Message push network error:", err?.message || err)
        }
      })
    )
  } catch (e) {
    console.error("push send error", e)
  }
}

export async function sendIncomingCallPush(pool, {
  recipientId,
  callerName,
  conversationId,
  callId,
  mode,
}) {
  if (!isFcmConfigured()) return
  try {
    const { rows: devices } = await pool.query(
      `SELECT id, token FROM "DeviceToken" WHERE "userId" = $1`,
      [recipientId]
    )
    if (devices.length === 0) return

    const accessToken = await getFcmAccessToken()
    if (!accessToken) return

    const callLabel = mode === "AUDIO" ? "voice call" : "video call"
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
                data: {
                  type: "INCOMING_CALL",
                  conversationId,
                  callId,
                  mode: mode === "AUDIO" ? "AUDIO" : "VIDEO",
                  callerName: callerName || "SparkLovo Member",
                },
                android: {
                  priority: "high",
                  ttl: "40s",
                },
              },
            }),
          })
          if (!res.ok) {
            const text = await res.text().catch(() => "")
            console.error("[FCM] Call push failed:", res.status, text)
            if (
              (res.status === 404 || res.status === 400) &&
              (text.includes("UNREGISTERED") || text.includes("NOT_FOUND"))
            ) {
              await pool.query(`DELETE FROM "DeviceToken" WHERE id = $1`, [
                device.id,
              ])
            }
          }
        } catch (err) {
          console.error("[FCM] Call push network error:", err?.message || err)
        }
      })
    )
  } catch (e) {
    console.error("incoming call push error", e)
  }
}
