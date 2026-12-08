# Spark Mobile API Contract (Android Client Reference)

All authenticated user endpoints accept **either** a web Auth.js session cookie **or** a mobile `Authorization: Bearer <accessToken>` header.

- **Base API URL (dev):** `http://10.0.2.2:3000` (Android Emulator) or `http://<host-ip>:3000` (physical device)
- **Socket.io URL (dev):** `http://10.0.2.2:4000`

---

## 1. Mobile Authentication (Rotating Refresh Tokens)

| Method & Path | Body | Response |
|---|---|---|
| `POST /api/mobile/auth/register` | `{ email, password, deviceId? }` | `201` `{ accessToken, refreshToken, expiresIn, user }` |
| `POST /api/mobile/auth/login` | `{ email, password, deviceId? }` | `200` `{ accessToken, refreshToken, expiresIn, user }` |
| `POST /api/mobile/auth/refresh` | `{ refreshToken, deviceId? }` | `200` `{ accessToken, refreshToken, expiresIn, user }` (old token revoked; replay revokes all sessions) |
| `POST /api/mobile/auth/logout` | `{ refreshToken?, deviceToken? }` | `200` `{ ok: true }` |
| `GET /api/mobile/me` | Header `Authorization: Bearer ...` | `200` `{ user, profile, preference, latestVerification, wallet }` |
| `DELETE /api/account` | `{ password }` + Bearer token | `200` `{ ok: true }` (Play Store self-service account deletion) |

- Access token TTL: **15 minutes** (`expiresIn: 900`).
- Refresh token TTL: **30 days** (rotated on every refresh).

---

## 2. Profile, Photos, Preferences & Location

All endpoints require `Authorization: Bearer <accessToken>`:

- `GET /api/profile` / `PUT /api/profile` (`{ displayName, bio?, birthDate, gender, city?, interests[] }`)
- `POST /api/profile/photo` (`multipart/form-data`, field `file`, max 5MB, JPEG/PNG/WebP/GIF/AVIF)
- `PATCH /api/profile/photo/:id` (set as primary photo) / `DELETE /api/profile/photo/:id`
- `POST /api/profile/location` (`{ latitude, longitude, city? }`)
- `POST /api/profile/verify` (`multipart/form-data`, field `file` — verification selfie)
- `GET /api/preferences` / `PUT /api/preferences` (`{ minAge, maxAge, maxDistanceKm, seekingGenders[] }`)

---

## 3. Discovery, Swiping, Boost & Safety

- `GET /api/discover` → `{ candidates: [...] }` (Boosted profiles sorted first; bios redacted for free/0-coin viewers)
- `POST /api/swipe` → `{ swipeeId, type: "LIKE" | "PASS" | "SUPERLIKE" }`
  - Returns `402` `{ code: "INSUFFICIENT_COINS", required }` if balance is too low for `SUPERLIKE`.
  - On mutual match, returns `{ match: true, matchId, conversationId, coinBalance? }` and sends an FCM push notification to the partner.
- `POST /api/boost` → `{ ok: true, boostedUntil, coinBalance }` (`402` if insufficient coins, `409` if already boosted)
- `POST /api/block` / `DELETE /api/block` (`{ targetId }`)
- `POST /api/report` (`{ targetId, reason, details? }`)

---

## 4. Matches, Chat History & Real-Time Socket.io

- `GET /api/matches` → `{ matches: [...] }` (includes `conversationId`, `otherUser`, `unreadCount`, `lastMessage`, `lastActivityAt`; contact info redacted for free viewers)
- `GET /api/conversations/:id/messages` → `{ messages: [...] }` (includes `hasRedactedContact` flag)
- `GET /api/conversations/unread` → `{ total, byConversation }`
- `POST /api/chat/upload` (`multipart/form-data`, field `file`) → `{ url }`
- `GET /api/socket-token` → `{ token }` (pass in Socket.io `auth: { token }`)

### Socket.io Events (`:4000`)
- **Emit:**
  - `conversation:join` `{ conversationId }` → ack `{ ok: true }`
  - `conversation:leave` `{ conversationId }`
  - `message:send` `{ conversationId, type: "TEXT" | "IMAGE", content, mediaUrl? }` → ack `{ ok, message, wallet }` or `{ error, code: "INSUFFICIENT_CREDITS" | "CONTACT_RESTRICTED" }`
  - `typing:start` / `typing:stop` `{ conversationId }`
  - `messages:read` `{ conversationId }`
  - `presence:query` `{ userIds: string[] }` → ack `{ ok: true, onlineMap }`
- **Listen:**
  - `message:new` (redacted automatically for free/0-coin recipients)
  - `notification:message` `{ conversationId, message }`
  - `typing:update` `{ conversationId, userId, isTyping }`
  - `messages:read` `{ conversationId, readerId, messageIds }`
  - `presence:update` `{ userId, online, lastSeenAt }`

---

## 5. Wallet & Google Play Billing (Android-Only Purchases)

- `GET /api/wallet` → balance, free messages remaining, Premium/Boost status, pricing, ledger, payments
- `GET /api/payments/google-play/products` → SKU catalog:
  - `spark_coins_10` ($1.50 → 10 coins)
  - `spark_coins_33` ($5.00 → 33 coins)
  - `spark_coins_100` ($10.00 → 100 coins)
  - `spark_coins_150` ($15.00 → 150 coins)
  - `spark_coins_333` ($20.00 → 333 coins)
  - `spark_coins_416` ($25.00 → 416 coins)
  - `spark_premium_monthly` (Monthly Premium — 30 days)
- `POST /api/payments/google-play/verify` (`{ productId, purchaseToken, orderId? }`)
  - Idempotent on `purchaseToken`; verifies via Google Play Developer API v3 (or accepts `sandbox_*` tokens when `NODE_ENV !== "production"` / `ALLOW_SANDBOX_PAYMENTS=true`).

---

## 6. Push Notifications (FCM)

- `POST /api/devices/register` (`{ token, platform: "ANDROID" }`)
- `DELETE /api/devices/register` (`{ token }`)
- Notification channels: `spark_default` (matches), `spark_messages` (offline chat messages).
- Data payloads:
  - Match: `{ type: "NEW_MATCH", matchId, conversationId }`
  - Message: `{ type: "NEW_MESSAGE", conversationId }`
