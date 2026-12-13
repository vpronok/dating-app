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

  const privateKey = process.env.FCM_PRIVATE_KEY.replace(/\\n/g, "\n")
  const now = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const claim = base64url(
    JSON.stringify({
      iss: process.env.FCM_CLIENT_EMAIL,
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
  if (!res.ok) return null
  const body = await res.json()
  if (!body.access_token) return null

  cachedToken = {
    token: body.access_token,
    expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
  }
  return cachedToken.token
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
                },
                android: {
                  priority: "high",
                  notification: {
                    channel_id: "spark_messages",
                  },
                },
              },
            }),
          })
          if (res.status === 404 || res.status === 400) {
            const text = await res.text()
            if (text.includes("UNREGISTERED") || text.includes("NOT_FOUND")) {
              await pool.query(`DELETE FROM "DeviceToken" WHERE id = $1`, [
                device.id,
              ])
            }
          }
        } catch {
          // non-blocking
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
                notification: {
                  title: `Incoming ${callLabel} · SparkLovo`,
                  body: `${callerName || "Someone"} is calling you…`,
                },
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
                  notification: {
                    channel_id: "spark_calls",
                  },
                },
              },
            }),
          })
          if (res.status === 404 || res.status === 400) {
            const text = await res.text()
            if (text.includes("UNREGISTERED") || text.includes("NOT_FOUND")) {
              await pool.query(`DELETE FROM "DeviceToken" WHERE id = $1`, [
                device.id,
              ])
            }
          }
        } catch {
          // non-blocking
        }
      })
    )
  } catch (e) {
    console.error("incoming call push error", e)
  }
}
