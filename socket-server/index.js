import "dotenv/config"
import { createServer } from "http"
import { Server } from "socket.io"
import { createAdapter } from "@socket.io/redis-adapter"
import { createClient } from "redis"
import jwt from "jsonwebtoken"
import pkg from "pg"
import { containsContactInfo, redactContactInfo } from "./contact-filter.js"
import { isFcmConfigured, sendOfflineMessagePush } from "./push.js"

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

// Clear any stale presence keys from a previous server lifecycle
for await (const batch of pubClient.scanIterator({ MATCH: "presence:sockets:*" })) {
  const keys = Array.isArray(batch) ? batch : [batch]
  if (keys.length > 0) await pubClient.del(keys)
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

      // If recipient is offline on sockets, send FCM push notification (with redacted preview if free)
      if (isFcmConfigured()) {
        pubClient
          .sCard(`presence:sockets:${membership.otherUserId}`)
          .then(async (onlineSockets) => {
            if (onlineSockets > 0) return
            const preview =
              recipientMessage.type === "IMAGE"
                ? "Sent a photo"
                : recipientMessage.content.slice(0, 120)
            await sendOfflineMessagePush(pool, {
              recipientId: membership.otherUserId,
              senderName,
              conversationId,
              preview,
            })
          })
          .catch(() => {})
      }

      ack?.({ ok: true, message, wallet: walletState })
    } catch (e) {
      console.error("message:send error", e)
      ack?.({ error: "Server error" })
    }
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
      }
    } catch (e) {
      console.error("presence disconnect error", e)
    }
  })
})

httpServer.listen(PORT, () => {
  console.log(`Socket.io server listening on :${PORT}`)
})
