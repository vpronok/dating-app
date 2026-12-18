import "dotenv/config"
import { randomUUID } from "crypto"
import { createServer } from "http"
import { Server } from "socket.io"
import { createAdapter } from "@socket.io/redis-adapter"
import { createClient } from "redis"
import jwt from "jsonwebtoken"
import pkg from "pg"
import { containsContactInfo, redactContactInfo } from "./contact-filter.js"
import {
  isFcmConfigured,
  sendIncomingCallPush,
  sendLikedOnlinePush,
  sendMissedCallPush,
  sendOfflineMessagePush,
} from "./push.js"

const { Pool } = pkg

const PORT = process.env.PORT || 4000
const SECRET = process.env.SOCKET_JWT_SECRET
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)

if (!SECRET) {
  console.error("Missing SOCKET_JWT_SECRET")
  process.exit(1)
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const httpServer = createServer((req, res) => {
  if (req.url?.startsWith("/socket.io")) return
  if (req.url === "/" || req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" })
    res.end(
      JSON.stringify({
        status: "ok",
        service: "dating-app-socket-server",
      })
    )
    return
  }
  res.writeHead(404, { "Content-Type": "application/json" })
  res.end(JSON.stringify({ error: "Not found" }))
})
const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_ORIGINS.length === 1 ? CLIENT_ORIGINS[0] : CLIENT_ORIGINS,
    credentials: true,
  },
})

// --- Redis adapter (lets multiple socket instances share events) ---
const pubClient = createClient({ url: process.env.REDIS_URL })
const subClient = pubClient.duplicate()
await Promise.all([pubClient.connect(), subClient.connect()])
io.adapter(createAdapter(pubClient, subClient))
console.log("Redis adapter connected")
console.log(
  isFcmConfigured()
    ? `FCM push notifications: ENABLED (project: ${process.env.FCM_PROJECT_ID})`
    : "FCM push notifications: DISABLED (missing FCM_PROJECT_ID / FCM_CLIENT_EMAIL / FCM_PRIVATE_KEY)"
)

// Clear any stale presence keys from a previous server lifecycle
for await (const batch of pubClient.scanIterator({ MATCH: "presence:sockets:*" })) {
  const keys = Array.isArray(batch) ? batch : [batch]
  if (keys.length > 0) await pubClient.del(keys)
}

// --- Voice & Video Call Signaling + Server-Enforced Per-Minute Coin Billing ---
const activeCalls = new Map() // callId -> call state
const userActiveCall = new Map() // userId -> callId

async function chargeCallMinute(call) {
  if (call.callerIsPremium || call.coinsPerMinute <= 0) {
    call.minutesBilled += 1
    io.to(`user:${call.callerId}`).emit("call:billing", {
      callId: call.callId,
      minutesBilled: call.minutesBilled,
      coinsPerMinute: call.coinsPerMinute,
      isPremium: true,
    })
    return { ok: true, isPremium: true }
  }

  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const userRes = await client.query(
      `SELECT "coinBalance", "premiumUntil" FROM "User" WHERE id = $1 FOR UPDATE`,
      [call.callerId]
    )
    if (userRes.rows.length === 0) {
      await client.query("ROLLBACK")
      return { ok: false, reason: "USER_NOT_FOUND" }
    }

    const u = userRes.rows[0]
    const isPremiumNow = Boolean(u.premiumUntil && new Date(u.premiumUntil) > new Date())
    if (isPremiumNow) {
      await client.query("COMMIT")
      call.callerIsPremium = true
      call.minutesBilled += 1
      io.to(`user:${call.callerId}`).emit("call:billing", {
        callId: call.callId,
        coinBalance: u.coinBalance,
        minutesBilled: call.minutesBilled,
        coinsPerMinute: call.coinsPerMinute,
        isPremium: true,
      })
      return { ok: true, isPremium: true, coinBalance: u.coinBalance }
    }

    if (u.coinBalance < call.coinsPerMinute) {
      await client.query("ROLLBACK")
      return { ok: false, reason: "INSUFFICIENT_COINS", coinBalance: u.coinBalance }
    }

    const nextBalance = u.coinBalance - call.coinsPerMinute
    await client.query(`UPDATE "User" SET "coinBalance" = $1 WHERE id = $2`, [
      nextBalance,
      call.callerId,
    ])
    const label = call.mode === "AUDIO" ? "Voice call (1 min)" : "Video call (1 min)"
    await client.query(
      `INSERT INTO "CoinTransaction"
        (id, "userId", amount, "balanceAfter", type, description, reference, "createdAt")
       VALUES (gen_random_uuid(), $1, $2, $3, 'CALL_SPEND'::"CoinTransactionType", $4, $5, now())`,
      [call.callerId, -call.coinsPerMinute, nextBalance, label, call.conversationId]
    )
    await client.query("COMMIT")

    call.minutesBilled += 1
    io.to(`user:${call.callerId}`).emit("call:billing", {
      callId: call.callId,
      coinBalance: nextBalance,
      minutesBilled: call.minutesBilled,
      coinsPerMinute: call.coinsPerMinute,
      isPremium: false,
    })

    if (nextBalance < call.coinsPerMinute) {
      io.to(`user:${call.callerId}`).emit("call:low-balance", {
        callId: call.callId,
        coinBalance: nextBalance,
        coinsPerMinute: call.coinsPerMinute,
        message: "Low balance: less than 1 minute remaining on this call.",
      })
    }

    return { ok: true, isPremium: false, coinBalance: nextBalance }
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    console.error("chargeCallMinute error", e)
    return { ok: false, reason: "SERVER_ERROR" }
  } finally {
    client.release()
  }
}

function buildIncomingCallPayload(call) {
  return {
    callId: call.callId,
    conversationId: call.conversationId,
    roomName: call.roomName,
    mode: call.mode,
    coinsPerMinute: call.coinsPerMinute,
    caller: call.callerSnapshot || {
      id: call.callerId,
      displayName: "SparkLovo Member",
      photo: null,
      isVerified: false,
    },
  }
}

async function persistCallLogMessage(call, reason, durationSeconds) {
  try {
    let outcome = "MISSED"
    if (call.connectedAt) {
      outcome = "COMPLETED"
    } else if (reason === "DECLINED") {
      outcome = "DECLINED"
    } else if (reason === "CANCELLED") {
      outcome = "CANCELLED"
    } else {
      outcome = "MISSED"
    }

    const content = JSON.stringify({
      mode: call.mode,
      outcome,
      durationSeconds,
    })

    const { rows } = await pool.query(
      `INSERT INTO "Message" (id, "conversationId", "senderId", content, "mediaUrl", type, status, "createdAt")
       VALUES (gen_random_uuid(), $1, $2, $3, NULL, 'CALL'::"MessageType", 'READ', now())
       RETURNING id, "conversationId", "senderId", content, "mediaUrl", type, status, "createdAt"`,
      [call.conversationId, call.callerId, content]
    )
    const callMessage = rows[0]
    if (!callMessage) return

    await pool.query(
      `UPDATE "Conversation" SET "lastMessageAt" = now() WHERE id = $1`,
      [call.conversationId]
    )

    io.to(`user:${call.callerId}`).emit("message:new", callMessage)
    io.to(`user:${call.calleeId}`).emit("message:new", callMessage)

    // Notify callee of missed call (updates sidebar preview / unread badge and replaces ringing FCM alert)
    if (outcome === "MISSED" || outcome === "CANCELLED") {
      const senderName = call.callerSnapshot?.displayName || "SparkLovo Member"
      io.to(`user:${call.calleeId}`).emit("notification:message", {
        conversationId: call.conversationId,
        senderName,
        message: callMessage,
      })
      if (isFcmConfigured()) {
        sendMissedCallPush(pool, {
          recipientId: call.calleeId,
          callerName: senderName,
          conversationId: call.conversationId,
          callId: call.callId,
          mode: call.mode,
        }).catch(() => {})
      }
    }
  } catch (e) {
    console.error("persistCallLogMessage error", e)
  }
}

function finalizeCall(callId, reason = "ENDED") {
  const call = activeCalls.get(callId)
  if (!call) return
  if (call.ringTimer) clearTimeout(call.ringTimer)
  if (call.billingTimer) clearInterval(call.billingTimer)
  if (call.disconnectTimers) {
    for (const timer of call.disconnectTimers.values()) clearTimeout(timer)
    call.disconnectTimers.clear()
  }
  activeCalls.delete(callId)
  if (userActiveCall.get(call.callerId) === callId) userActiveCall.delete(call.callerId)
  if (userActiveCall.get(call.calleeId) === callId) userActiveCall.delete(call.calleeId)

  const durationSeconds = call.connectedAt
    ? Math.max(0, Math.round((Date.now() - call.connectedAt) / 1000))
    : 0

  const payload = {
    callId,
    conversationId: call.conversationId,
    roomName: call.roomName,
    reason,
    durationSeconds,
    minutesBilled: call.minutesBilled,
  }
  io.to(`user:${call.callerId}`).emit("call:ended", payload)
  io.to(`user:${call.calleeId}`).emit("call:ended", payload)

  // Save WhatsApp-style call log message in chat timeline (non-blocking)
  persistCallLogMessage(call, reason, durationSeconds)
}

// --- Auth middleware ---
io.use((socket, next) => {
  const token = socket.handshake.auth?.token
  if (!token) return next(new Error("No token"))
  try {
    const payload = jwt.verify(token, SECRET)
    socket.data.userId = payload.sub
    next()
  } catch {
    next(new Error("Invalid token"))
  }
})

// Fetch members of a conversation and confirm userId belongs to it
async function getMembership(conversationId, userId) {
  const { rows } = await pool.query(
    `SELECT m."userAId", m."userBId"
     FROM "Conversation" c
     JOIN "Match" m ON m.id = c."matchId"
     WHERE c.id = $1 AND ($2 = m."userAId" OR $2 = m."userBId")
     LIMIT 1`,
    [conversationId, userId]
  )
  if (rows.length === 0) return null
  const { userAId, userBId } = rows[0]
  return {
    otherUserId: userAId === userId ? userBId : userAId,
  }
}

// Is there a block between the two members of this conversation (either direction)?
async function blockBetween(conversationId) {
  const { rows } = await pool.query(
    `SELECT 1 FROM "Conversation" c
     JOIN "Match" m ON m.id = c."matchId"
     JOIN "Block" b
       ON (b."blockerId" = m."userAId" AND b."blockedId" = m."userBId")
       OR (b."blockerId" = m."userBId" AND b."blockedId" = m."userAId")
     WHERE c.id = $1 LIMIT 1`,
    [conversationId]
  )
  return rows.length > 0
}

// Fetch all non-blocked match partner IDs for presence broadcasts
async function getMatchPartnerIds(userId) {
  const { rows } = await pool.query(
    `SELECT CASE WHEN m."userAId" = $1 THEN m."userBId" ELSE m."userAId" END AS "partnerId"
     FROM "Match" m
     WHERE (m."userAId" = $1 OR m."userBId" = $1)
       AND NOT EXISTS (
         SELECT 1 FROM "Block" b
         WHERE (b."blockerId" = m."userAId" AND b."blockedId" = m."userBId")
            OR (b."blockerId" = m."userBId" AND b."blockedId" = m."userAId")
       )`,
    [userId]
  )
  return rows.map((r) => r.partnerId)
}

async function broadcastPresence(userId, online, lastSeenAt) {
  try {
    const partnerIds = await getMatchPartnerIds(userId)
    for (const pid of partnerIds) {
      io.to(`user:${pid}`).emit("presence:update", {
        userId,
        online,
        lastSeenAt,
      })
    }
  } catch (e) {
    console.error("broadcastPresence error", e)
  }
}

io.on("connection", (socket) => {
  const userId = socket.data.userId
  socket.join(`user:${userId}`)
  console.log(`✓ connected: user ${userId} (${socket.id})`)

  const presenceKey = `presence:sockets:${userId}`

  // If this user had a pending disconnect grace timer on an active call, clear it on reconnect
  const reconnectingCallId = userActiveCall.get(userId)
  if (reconnectingCallId) {
    const existingCall = activeCalls.get(reconnectingCallId)
    const pendingTimer = existingCall?.disconnectTimers?.get(userId)
    if (pendingTimer) {
      clearTimeout(pendingTimer)
      existingCall.disconnectTimers.delete(userId)
    }
    // If someone is currently ringing this user while their phone screen was off, immediately deliver call:incoming
    if (existingCall && existingCall.status === "RINGING" && existingCall.calleeId === userId) {
      socket.emit("call:incoming", buildIncomingCallPayload(existingCall))
    }
  }

  // Allow client (e.g. Android waking from screen-off or tapping call notification) to pull any ringing call
  socket.on("call:sync", () => {
    const cid = userActiveCall.get(userId)
    if (!cid) return
    const existing = activeCalls.get(cid)
    if (existing && existing.status === "RINGING" && existing.calleeId === userId) {
      socket.emit("call:incoming", buildIncomingCallPayload(existing))
    }
  })

  // Register presence:query synchronously so immediate queries on connect are never missed
  socket.on("presence:query", async ({ userIds }, ack) => {
    try {
      const ids = Array.isArray(userIds)
        ? userIds.filter((x) => typeof x === "string").slice(0, 100)
        : []
      const onlineMap = {}
      await Promise.all(
        ids.map(async (uid) => {
          const count = await pubClient.sCard(`presence:sockets:${uid}`)
          onlineMap[uid] = count > 0
        })
      )
      ack?.({ ok: true, onlineMap })
    } catch (e) {
      console.error("presence:query error", e)
      ack?.({ error: "Server error" })
    }
  })

async function notifyLikersUserOnline(onlineUserId) {
  try {
    const [profileRes, likersRes] = await Promise.all([
      pool.query(
        `SELECT p."displayName",
                (SELECT ph.url FROM "Photo" ph
                 WHERE ph."profileId" = p.id AND ph.status <> 'REJECTED'
                 ORDER BY ph."isPrimary" DESC, ph."order" ASC LIMIT 1) AS photo
         FROM "Profile" p WHERE p."userId" = $1 LIMIT 1`,
        [onlineUserId]
      ),
      pool.query(
        `SELECT s."swiperId" AS "watcherId",
                c.id AS "conversationId"
         FROM "Swipe" s
         JOIN "User" u ON u.id = s."swiperId"
         LEFT JOIN "Match" m
           ON (m."userAId" = LEAST(s."swiperId", $1) AND m."userBId" = GREATEST(s."swiperId", $1))
         LEFT JOIN "Conversation" c ON c."matchId" = m.id
         WHERE s."swipeeId" = $1
           AND s.type IN ('LIKE', 'SUPERLIKE')
           AND u."isActive" = true
           AND NOT EXISTS (
             SELECT 1 FROM "Block" b
             WHERE (b."blockerId" = $1 AND b."blockedId" = s."swiperId")
                OR (b."blockerId" = s."swiperId" AND b."blockedId" = $1)
           )
         LIMIT 100`,
        [onlineUserId]
      ),
    ])

    if (likersRes.rows.length === 0) return
    const displayName = profileRes.rows[0]?.displayName || "Someone you liked"
    const photo = profileRes.rows[0]?.photo || null

    await Promise.all(
      likersRes.rows.map(async ({ watcherId, conversationId }) => {
        if (watcherId === onlineUserId) return
        // 15-minute cooldown per watcher-target pair to prevent spam on quick refreshes
        const cooldownKey = `liked_online_notif:${watcherId}:${onlineUserId}`
        const acquired = await pubClient.set(cooldownKey, "1", { NX: true, EX: 900 })
        if (!acquired) return

        io.to(`user:${watcherId}`).emit("notification:liked-online", {
          userId: onlineUserId,
          displayName,
          photo,
          conversationId: conversationId || null,
        })

        if (isFcmConfigured()) {
          await sendLikedOnlinePush(pool, {
            recipientId: watcherId,
            likedUserId: onlineUserId,
            displayName,
            conversationId: conversationId || null,
          })
        }
      })
    )
  } catch (e) {
    console.error("notifyLikersUserOnline error", e)
  }
}

  // Record online socket and broadcast presence transition
  ;(async () => {
    try {
      const prevCount = await pubClient.sCard(presenceKey)
      await pubClient.sAdd(presenceKey, socket.id)
      await pubClient.expire(presenceKey, 60 * 60 * 24)
      await pool.query(`UPDATE "User" SET "lastActiveAt" = now() WHERE id = $1`, [
        userId,
      ])
      if (prevCount === 0) {
        await broadcastPresence(userId, true, null)
        notifyLikersUserOnline(userId).catch(() => {})
      }
    } catch (e) {
      console.error("presence connect error", e)
    }
  })()

  socket.on("conversation:join", async ({ conversationId }, ack) => {
    try {
      const membership = await getMembership(conversationId, userId)
      if (!membership) {
        return ack?.({ error: "Not a member of this conversation" })
      }
      if (await blockBetween(conversationId)) {
        return ack?.({ error: "This conversation is unavailable" })
      }
      socket.join(`conversation:${conversationId}`)
      ack?.({ ok: true })
    } catch (e) {
      console.error("join error", e)
      ack?.({ error: "Server error" })
    }
  })

  socket.on("conversation:leave", ({ conversationId }) => {
    if (!conversationId) return
    socket.to(`conversation:${conversationId}`).emit("typing:update", {
      conversationId,
      userId,
      isTyping: false,
    })
    socket.leave(`conversation:${conversationId}`)
  })

  socket.on("typing:start", async ({ conversationId }) => {
    try {
      if (!conversationId) return
      const membership = await getMembership(conversationId, userId)
      if (!membership) return
      socket.to(`conversation:${conversationId}`).emit("typing:update", {
        conversationId,
        userId,
        isTyping: true,
      })
    } catch (e) {
      console.error("typing:start error", e)
    }
  })

  socket.on("typing:stop", async ({ conversationId }) => {
    try {
      if (!conversationId) return
      const membership = await getMembership(conversationId, userId)
      if (!membership) return
      socket.to(`conversation:${conversationId}`).emit("typing:update", {
        conversationId,
        userId,
        isTyping: false,
      })
    } catch (e) {
      console.error("typing:stop error", e)
    }
  })

  socket.on("messages:read", async ({ conversationId }, ack) => {
    try {
      if (!conversationId) return ack?.({ error: "Invalid payload" })
      const membership = await getMembership(conversationId, userId)
      if (!membership) return ack?.({ error: "Forbidden" })

      const { rows } = await pool.query(
        `UPDATE "Message"
         SET status = 'READ'
         WHERE "conversationId" = $1 AND "senderId" <> $2 AND status <> 'READ'
         RETURNING id`,
        [conversationId, userId]
      )

      if (rows.length > 0) {
        const payload = {
          conversationId,
          readerId: userId,
          messageIds: rows.map((r) => r.id),
        }
        io.to(`conversation:${conversationId}`).emit("messages:read", payload)
        io.to(`user:${membership.otherUserId}`).emit("messages:read", payload)
      }

      ack?.({ ok: true, count: rows.length })
    } catch (e) {
      console.error("messages:read error", e)
      ack?.({ error: "Server error" })
    }
  })

  socket.on("message:send", async ({ conversationId, content, type, mediaUrl }, ack) => {
    try {
      if (!conversationId) return ack?.({ error: "Invalid payload" })

      const msgType = type === "IMAGE" ? "IMAGE" : "TEXT"
      const text = typeof content === "string" ? content.trim() : ""

      if (msgType === "TEXT") {
        if (!text) return ack?.({ error: "Empty message" })
        if (text.length > 2000) return ack?.({ error: "Message too long" })
      } else {
        if (!mediaUrl || typeof mediaUrl !== "string") {
          return ack?.({ error: "Missing image" })
        }
      }

      const membership = await getMembership(conversationId, userId)
      if (!membership) {
        return ack?.({ error: "Not a member of this conversation" })
      }
      if (await blockBetween(conversationId)) {
        return ack?.({ error: "This conversation is unavailable" })
      }

      // Atomic billing + message insert inside a DB transaction
      const client = await pool.connect()
      let message
      let walletState
      try {
        await client.query("BEGIN")

        const settingRes = await client.query(
          `SELECT "freeMessageLimit", "messageCoinCost"
           FROM "AppSetting" WHERE id = 'singleton' LIMIT 1`
        )
        const freeMessageLimit = settingRes.rows[0]?.freeMessageLimit ?? 6
        const messageCoinCost = settingRes.rows[0]?.messageCoinCost ?? 1

        const userRes = await client.query(
          `SELECT "coinBalance", "freeMessagesUsed", "premiumUntil"
           FROM "User" WHERE id = $1 FOR UPDATE`,
          [userId]
        )
        if (userRes.rows.length === 0) {
          await client.query("ROLLBACK")
          return ack?.({ error: "User not found" })
        }

        const u = userRes.rows[0]
        const isPremium = Boolean(u.premiumUntil && new Date(u.premiumUntil) > new Date())
        const senderHasPaidAccess = isPremium || u.coinBalance > 0

        if (!senderHasPaidAccess && msgType === "TEXT" && containsContactInfo(text)) {
          await client.query("ROLLBACK")
          return ack?.({
            error:
              "Sharing phone numbers or social handles is not available on the free plan. Buy coins or upgrade to Premium to share contact details.",
            code: "CONTACT_RESTRICTED",
          })
        }

        let nextCoinBalance = u.coinBalance
        let nextFreeUsed = u.freeMessagesUsed

        if (!isPremium) {
          if (u.freeMessagesUsed < freeMessageLimit) {
            nextFreeUsed = u.freeMessagesUsed + 1
            await client.query(
              `UPDATE "User" SET "freeMessagesUsed" = $1 WHERE id = $2`,
              [nextFreeUsed, userId]
            )
          } else if (messageCoinCost > 0) {
            if (u.coinBalance < messageCoinCost) {
              await client.query("ROLLBACK")
              return ack?.({
                error: `You've used all ${freeMessageLimit} free messages. Recharge coins or upgrade to Premium to reply.`,
                code: "INSUFFICIENT_CREDITS",
                wallet: {
                  coinBalance: u.coinBalance,
                  freeMessagesRemaining: 0,
                  isPremium: false,
                },
              })
            }
            nextCoinBalance = u.coinBalance - messageCoinCost
            await client.query(
              `UPDATE "User" SET "coinBalance" = $1 WHERE id = $2`,
              [nextCoinBalance, userId]
            )
            await client.query(
              `INSERT INTO "CoinTransaction"
                (id, "userId", amount, "balanceAfter", type, description, reference, "createdAt")
               VALUES (gen_random_uuid(), $1, $2, $3, 'MESSAGE_SPEND'::"CoinTransactionType", $4, $5, now())`,
              [
                userId,
                -messageCoinCost,
                nextCoinBalance,
                msgType === "IMAGE" ? "Sent chat photo" : "Sent chat message",
                conversationId,
              ]
            )
          }
        }

        const { rows } = await client.query(
          `INSERT INTO "Message" (id, "conversationId", "senderId", content, "mediaUrl", type, status, "createdAt")
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::"MessageType", 'SENT', now())
           RETURNING id, "conversationId", "senderId", content, "mediaUrl", type, status, "createdAt"`,
          [conversationId, userId, text, msgType === "IMAGE" ? mediaUrl : null, msgType]
        )
        message = rows[0]

        await client.query(
          `UPDATE "Conversation" SET "lastMessageAt" = now() WHERE id = $1`,
          [conversationId]
        )

        await client.query("COMMIT")

        walletState = {
          coinBalance: nextCoinBalance,
          freeMessagesRemaining: Math.max(0, freeMessageLimit - nextFreeUsed),
          isPremium,
        }
      } catch (txErr) {
        await client.query("ROLLBACK").catch(() => {})
        throw txErr
      } finally {
        client.release()
      }

      // Stop typing indicator for sender automatically
      socket.to(`conversation:${conversationId}`).emit("typing:update", {
        conversationId,
        userId,
        isTyping: false,
      })

      // Check recipient's paid status so free/0-coin recipients cannot view contact info
      let recipientMessage = message
      if (msgType === "TEXT" && containsContactInfo(message.content)) {
        const recipRes = await pool.query(
          `SELECT "coinBalance", "premiumUntil" FROM "User" WHERE id = $1`,
          [membership.otherUserId]
        )
        const r = recipRes.rows[0]
        const recipHasPaidAccess = Boolean(
          (r?.premiumUntil && new Date(r.premiumUntil) > new Date()) ||
            (r?.coinBalance ?? 0) > 0
        )
        if (!recipHasPaidAccess) {
          const { content: safeContent, redacted } = redactContactInfo(
            message.content
          )
          recipientMessage = {
            ...message,
            content: safeContent,
            hasRedactedContact: redacted,
          }
        }
      }

      const { rows: senderRows } = await pool.query(
        `SELECT "displayName" FROM "Profile" WHERE "userId" = $1 LIMIT 1`,
        [userId]
      )
      const senderName = senderRows[0]?.displayName ?? "New message"

      // Deliver raw message to sender's tabs and appropriately filtered message to recipient
      io.to(`user:${userId}`).emit("message:new", message)
      io.to(`user:${membership.otherUserId}`).emit("message:new", recipientMessage)
      io.to(`user:${membership.otherUserId}`).emit("notification:message", {
        conversationId,
        senderName,
        message: recipientMessage,
      })

      // Always dispatch FCM push to registered mobile devices (even if a desktop tab is open
      // or a backgrounded phone socket hasn't timed out yet). Android suppresses duplicates
      // automatically if the user is actively viewing this chat in the foreground.
      if (isFcmConfigured()) {
        const preview =
          recipientMessage.type === "IMAGE"
            ? "Sent a photo"
            : recipientMessage.content.slice(0, 120)
        sendOfflineMessagePush(pool, {
          recipientId: membership.otherUserId,
          senderName,
          conversationId,
          preview,
        }).catch(() => {})
      }

      ack?.({ ok: true, message, wallet: walletState })
    } catch (e) {
      console.error("message:send error", e)
      ack?.({ error: "Server error" })
    }
  })

  // --- Voice & Video Call Signaling Events ---
  socket.on("call:invite", async ({ conversationId, mode }, ack) => {
    try {
      if (!conversationId) return ack?.({ error: "Invalid call request" })
      const callMode = mode === "AUDIO" ? "AUDIO" : "VIDEO"
      const membership = await getMembership(conversationId, userId)
      if (!membership) return ack?.({ error: "Not a member of this conversation" })
      if (await blockBetween(conversationId)) {
        return ack?.({ error: "Calling is unavailable for this conversation" })
      }

      const calleeId = membership.otherUserId
      if (userActiveCall.has(userId)) {
        return ack?.({ error: "You are already on another call.", code: "BUSY" })
      }
      if (userActiveCall.has(calleeId)) {
        return ack?.({ error: "This user is currently on another call.", code: "BUSY" })
      }

      const [settingRes, callerRes, profileRes] = await Promise.all([
        pool.query(
          `SELECT "callCoinsPerMinute" FROM "AppSetting" WHERE id = 'singleton' LIMIT 1`
        ),
        pool.query(
          `SELECT "coinBalance", "premiumUntil" FROM "User" WHERE id = $1 LIMIT 1`,
          [userId]
        ),
        pool.query(
          `SELECT p."displayName", p."isVerified",
                  (SELECT ph.url FROM "Photo" ph
                   WHERE ph."profileId" = p.id AND ph.status <> 'REJECTED'
                   ORDER BY ph."isPrimary" DESC, ph."order" ASC LIMIT 1) AS photo
           FROM "Profile" p WHERE p."userId" = $1 LIMIT 1`,
          [userId]
        ),
      ])

      const coinsPerMinute = settingRes.rows[0]?.callCoinsPerMinute ?? 10
      const caller = callerRes.rows[0]
      if (!caller) return ack?.({ error: "Account not found" })
      const callerIsPremium = Boolean(
        caller.premiumUntil && new Date(caller.premiumUntil) > new Date()
      )

      if (!callerIsPremium && coinsPerMinute > 0 && caller.coinBalance < coinsPerMinute) {
        return ack?.({
          error: `Calls cost ${coinsPerMinute} coins/min (free for Premium). Top up your wallet to place a call.`,
          code: "INSUFFICIENT_COINS",
          required: coinsPerMinute,
        })
      }

      const callId = randomUUID()
      const roomName = `spark-call-${callId}`
      const callerProfile = profileRes.rows[0]
      const callerName = callerProfile?.displayName ?? "SparkLovo Member"

      const callerSnapshot = {
        id: userId,
        displayName: callerName,
        photo: callerProfile?.photo ?? null,
        isVerified: Boolean(callerProfile?.isVerified),
      }

      const call = {
        callId,
        conversationId,
        roomName,
        callerId: userId,
        calleeId,
        mode: callMode,
        status: "RINGING",
        coinsPerMinute,
        callerIsPremium,
        callerSnapshot,
        minutesBilled: 0,
        connectedAt: null,
        ringTimer: null,
        billingTimer: null,
        disconnectTimers: new Map(),
      }

      call.ringTimer = setTimeout(() => {
        if (call.status === "RINGING") {
          finalizeCall(callId, "NO_ANSWER")
        }
      }, 40_000)

      activeCalls.set(callId, call)
      userActiveCall.set(userId, callId)
      userActiveCall.set(calleeId, callId)

      io.to(`user:${calleeId}`).emit("call:incoming", buildIncomingCallPayload(call))

      // Always dispatch high-priority FCM wake-up push for mobile devices so locked/killed
      // phones ring immediately even if a web tab is open or a stale socket hasn't timed out.
      if (isFcmConfigured()) {
        sendIncomingCallPush(pool, {
          recipientId: calleeId,
          callerId: userId,
          callerName,
          callerPhoto: callerProfile?.photo ?? null,
          conversationId,
          callId,
          roomName,
          mode: callMode,
          coinsPerMinute,
        }).catch(() => {})
      }

      ack?.({
        ok: true,
        callId,
        roomName,
        mode: callMode,
        coinsPerMinute,
        isPremium: callerIsPremium,
        coinBalance: caller.coinBalance,
      })
    } catch (e) {
      console.error("call:invite error", e)
      ack?.({ error: "Could not start call" })
    }
  })

  socket.on("call:accept", async ({ callId }, ack) => {
    try {
      const call = activeCalls.get(callId)
      if (!call || call.calleeId !== userId || call.status !== "RINGING") {
        return ack?.({ error: "Call is no longer available" })
      }
      if (call.ringTimer) {
        clearTimeout(call.ringTimer)
        call.ringTimer = null
      }

      // Charge first minute atomically upon connect (free for Premium callers)
      const firstCharge = await chargeCallMinute(call)
      if (!firstCharge.ok) {
        finalizeCall(callId, firstCharge.reason || "INSUFFICIENT_COINS")
        return ack?.({ error: "Caller does not have enough coins to connect." })
      }

      call.status = "ACTIVE"
      call.connectedAt = Date.now()

      // Bill each subsequent minute server-side
      call.billingTimer = setInterval(async () => {
        if (!activeCalls.has(callId)) return
        const res = await chargeCallMinute(call)
        if (!res.ok) {
          finalizeCall(callId, res.reason || "INSUFFICIENT_COINS")
        }
      }, 60_000)

      const acceptedPayload = {
        callId: call.callId,
        conversationId: call.conversationId,
        roomName: call.roomName,
        mode: call.mode,
        coinsPerMinute: call.coinsPerMinute,
        callerIsPremium: call.callerIsPremium,
      }
      io.to(`user:${call.callerId}`).emit("call:accepted", acceptedPayload)
      io.to(`user:${call.calleeId}`).emit("call:accepted", acceptedPayload)
      ack?.({ ok: true, ...acceptedPayload })
    } catch (e) {
      console.error("call:accept error", e)
      ack?.({ error: "Could not accept call" })
    }
  })

  socket.on("call:decline", ({ callId }) => {
    const call = activeCalls.get(callId)
    if (!call) return
    if (call.calleeId !== userId && call.callerId !== userId) return
    finalizeCall(callId, "DECLINED")
  })

  socket.on("call:cancel", ({ callId }) => {
    const call = activeCalls.get(callId)
    if (!call || call.callerId !== userId) return
    finalizeCall(callId, "CANCELLED")
  })

  socket.on("call:end", ({ callId, reason }) => {
    const call = activeCalls.get(callId)
    if (!call) return
    if (call.callerId !== userId && call.calleeId !== userId) return
    finalizeCall(callId, typeof reason === "string" && reason ? reason : "ENDED")
  })

  socket.on("disconnect", async () => {
    console.log(`✗ disconnected: user ${userId}`)
    try {
      await pubClient.sRem(presenceKey, socket.id)
      const remaining = await pubClient.sCard(presenceKey)
      if (remaining === 0) {
        await pubClient.del(presenceKey)
        const nowIso = new Date().toISOString()
        await pool.query(
          `UPDATE "User" SET "lastActiveAt" = now() WHERE id = $1`,
          [userId]
        )
        await broadcastPresence(userId, false, nowIso)

        // Clean up any RINGING or ACTIVE call if user fully disconnected (app crash / tab close)
        const activeCallId = userActiveCall.get(userId)
        if (activeCallId) {
          const call = activeCalls.get(activeCallId)
          if (call && call.status === "RINGING") {
            finalizeCall(activeCallId, call.callerId === userId ? "CANCELLED" : "NO_ANSWER")
          } else if (call && call.status === "ACTIVE") {
            const prevTimer = call.disconnectTimers?.get(userId)
            if (prevTimer) clearTimeout(prevTimer)
            const timer = setTimeout(() => {
              if (activeCalls.has(activeCallId)) {
                finalizeCall(activeCallId, "PARTNER_DISCONNECTED")
              }
            }, 8_000)
            call.disconnectTimers?.set(userId, timer)
          }
        }
      }
    } catch (e) {
      console.error("presence disconnect error", e)
    }
  })
})

httpServer.listen(PORT, () => {
  console.log(`Socket.io server listening on :${PORT}`)
})
