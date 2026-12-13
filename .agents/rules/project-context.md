---
trigger: always_on
---

# Dating App — Project Context & Handoff

## Product Vision & Target Market
- Full-stack dating platform: responsive **web app MVP first**, followed by an **Android app** (target market: Kenya / East Africa, where Android dominates).
- Planned monetization (Phase 3): freemium base + subscription tiers + consumables (boosts, super-likes, rewind) + light ads, with **M-Pesa / mobile money + cards** on web and Google Play Billing on Android.

## Environment & Toolchain
- **All dev tooling runs inside WSL2 Debian** (`/root/projects/dating-app`, accessible from Windows at `\\wsl.localhost\Debian\root\projects\dating-app`). Node, npm, Git, PostgreSQL, and Redis are installed only in Debian WSL — not on Windows.
- Always run `npm`, `npx`, `git`, `psql`, and `redis-server` inside Debian WSL.
- Services do not auto-start in WSL: run `sudo service postgresql start && sudo service redis-server start` per session.
- Running the app requires **two dev servers**:
  1. Next.js app (repo root): `npm run dev` (`http://localhost:3000`)
  2. Socket.io server (`socket-server/`): `npm run dev` (`http://localhost:4000`)

## Tech Stack
- **Web App**: Next.js 16.4.5 (App Router, Turbopack, Cache Components enabled), React 19, TypeScript, Tailwind CSS v4.
- **Auth**: Auth.js v5 (`next-auth@beta`) + `@auth/prisma-adapter` + Credentials provider (mandatory JWT session strategy), `bcryptjs`, `zod`, `AUTH_SECRET` in `.env`.
- **Database**: PostgreSQL (`dating_db`, user `dating_user`) via Prisma 7.10.1 (`prisma7.config.ts`, `@prisma/adapter-pg` + `pg` in `src/lib/prisma.ts`, generator `prisma-client-js`).
- **Real-Time Chat**: Standalone Socket.io server in `socket-server/` using `@socket.io/redis-adapter` + Redis + short-lived JWT handshake issued by `/api/socket-token` (`SOCKET_JWT_SECRET`).
- **Hosting**: Live in production on Worldstream at `https://sparklovo.com` (and `https://ws.sparklovo.com`), brand name **SparkLovo**.

## Key Technical Conventions & Gotchas
- **Next.js 16 `proxy.ts`**: Route protection lives in `src/proxy.ts` (`export default NextAuth(authConfig).auth`, never `middleware.ts`), importing only edge-safe `src/auth.config.ts`.
- **Cache Components**: Every dynamic Server Component page accessing `auth()`, cookies, or per-user DB data must begin with `export const instant = false`.
- **Prisma 7**: Never put `url` in `prisma/schema.prisma`; datasource URL is configured in `prisma7.config.ts`. Keep `serverExternalPackages: ["@prisma/client", "pg"]` in `next.config.ts`. Use `npx prisma migrate deploy` in production (do not grant `CREATEDB` to the prod DB user).
- **Turbopack cache**: After config, proxy, env, or Prisma schema changes, clear `.next` (`rm -rf .next && npm run dev`) if changes do not appear.
- **Photo Storage**: Isolated behind `src/lib/storage.ts` (local `uploads/` directory during dev; swap only this helper to Cloudinary or Linode Object Storage for production).
- **Match Ordering**: Always insert `Match` rows with sorted `[userAId, userBId]` to match `@@unique([userAId, userBId])`.
- **Geolocation**: Currently `latitude`/`longitude` floats + Haversine in `src/lib/geo.ts` (PostGIS & `pgvector` deferred until scale).

## Completed Milestones (Verified in Repo)
1. **Steps 1–4**: Next.js 16 scaffold, PostgreSQL + Prisma 7 + Redis setup, core dating schema, Auth.js v5 (`/login`, `/signup`, `/api/auth/register`, `src/proxy.ts`).
2. **Step 5**: Profile CRUD & local photo upload (`/profile`, `/api/profile`, `/api/profile/photo`).
3. **Step 6**: Discovery & matching (`/discover`, `/api/discover`, `/api/swipe`, Haversine distance).
4. **Steps 7A–7B**: Standalone Socket.io + Redis adapter chat (`/matches`, `/chat/[conversationId]`, `/api/conversations/[id]/messages`, `/api/socket-token`).
5. **Step 8-pre & Step 8**: Chat image/emoji support (`chat_media` migration, `/api/chat/upload`), Safety block & report (`block_report` migration, `/api/block`, `/api/report`), Preferences & location capture (`/settings`, `/api/preferences`, `/api/profile/location`).
6. **Step 9A**: Admin Panel + Photo Moderation (`/admin`, `/admin/photos`, `/admin/reports`, `/admin/users` + `/api/admin/*`, proxy-level `ADMIN` guard in `src/auth.config.ts`, self-suspend/404 guards, and `/api/uploads/[filename]` image serving route; `socket-test` and stray `socket-server/route.ts` removed; end-to-end verified).
7. **Web MVP Polish & UX**:
   - Cohesive light-mode responsive UI across `/`, `/login`, `/signup`, `/discover`, `/matches`, `/chat/[conversationId]`, `/profile`, `/settings`, and `/admin` (with `AppNav`, sign-out, and desktop sidebar admin console).
   - Overhauled `/profile` with Day/Month/Year DOB selectors, gender pills aligned with `/settings`, live profile preview card, interactive interest chips, and photo management (`Set main` / `Delete` via `/api/profile/photo/[id]`).
   - Configurable photo upload approval policy (`AppSetting` / `PhotoApprovalMode`: `AUTO_APPROVE` vs `MANUAL_REVIEW`) via `/api/admin/settings` and `/api/admin/photos/approve-all`.
   - Tactile `/discover` swipe deck with pointer/touch drag gestures, card tilt, LIKE/NOPE/SUPER stamps, multi-photo carousel, keyboard shortcuts, and "It's a Match!" modal linking straight to chat.
   - Real-time chat polish: deduplicated `SocketProvider`, desktop split-pane + mobile full-screen layout, optimistic message sending, live typing indicators, read receipts (`✓` / `✓✓`), date dividers, and realtime unread badges (`/api/conversations/unread`).
   - Photo/selfie verification flow (`VerificationRequest` migration, `/api/profile/verify`, `/admin/verifications`, `/api/admin/verifications/[id]`, and verified `✓` badges across Discover, Matches, Chat, and Profile).
   - Consistent `lucide-react` SVG icon system across all pages.
8. **Phase 3 — Monetization**:
   - Unified coin wallet + optional Monthly Premium (`add_monetization` migration: `User` `coinBalance`, `freeMessagesUsed`, `premiumUntil`, `boostedUntil`, `CoinTransaction`, `PaymentTransaction` with `GOOGLE_PLAY` ready for Android, and dynamic pricing fields on `AppSetting`).
   - Exact tiered coin recharge engine (`src/lib/monetization.ts`): \$1.50–\$5.00 (\$0.15/coin), \$5.01–\$15.00 (\$0.10/coin), \$15.01–\$25.00 (\$0.06/coin).
   - Server-enforced 6 free messages account-wide in `socket-server/index.js` (atomic `SELECT ... FOR UPDATE` transaction; beyond 6 free messages, non-Premium users remain able to receive/read messages while sending costs coins or requires Premium).
   - Monetized Super Likes (`/api/swipe`, atomic coin deduction) and Profile Boosts (`/api/boost` + priority sorting in `/api/discover`).
   - Web checkout (`/wallet`, `/api/payments/checkout`, `/api/payments/mpesa/callback`, `/api/payments/paystack/verify`, `/api/payments/paystack/webhook`) supporting M-Pesa Daraja STK Push (Paybill & Buy Goods Till), Paystack Card/M-Pesa checkout, and Dev Sandbox mode (auto-blocked in production unless `ALLOW_SANDBOX_PAYMENTS=true`).
   - Admin Monetization Console (`/admin/monetization`, `/api/admin/settings`, `/api/admin/credits`, `/api/admin/payments/[id]/credit`) for dynamic pricing, gateway `.env` status, direct manual coin/Premium grants, and idempotent 1-click recovery of pending/failed payments with full audit log.
   - Real-time Online/Offline presence via Redis (`presence:sockets:<userId>`, `presence:query`, `presence:update`) across ChatHeader, ChatSidebar, and Matches.
   - Two-sided contact-sharing protection (`src/lib/contact-filter.ts` + `socket-server/contact-filter.js`): blocks free/0-coin users from sending phone numbers/social handles in chat & profile bio, and redacts them for free/0-coin recipients until they buy coins or upgrade to Premium.
9. **Mobile API Bridge (Android Ready)**:
   - `add_mobile_bridge` migration (`RefreshToken` SHA-256 hashed rotating tokens + `DeviceToken` for FCM).
   - Unified `getAuthUser(req)` helper (`src/lib/mobile-auth.ts`) supporting both mobile `Authorization: Bearer <accessToken>` JWTs and web Auth.js cookies across all 16 user API routes.
   - Mobile endpoints: `/api/mobile/auth/{register,login,refresh,logout}`, `/api/mobile/me`, `/api/matches`, `/api/devices/register`, and Play Store–required `/api/account` (`DELETE`).
   - Google Play Billing SKU catalog & idempotent server verification (`/api/payments/google-play/products`, `/api/payments/google-play/verify`, `src/lib/payments/google-play.ts`).
   - Zero-dependency FCM HTTP v1 push notifications (`src/lib/push/fcm.ts`, `socket-server/push.js`) triggered on mutual matches (`/api/swipe`) and offline chat messages (`socket-server/index.js`).
   - Full Android client contract documented in `docs/mobile-api.md` and `.env.example`.
10. **Phase 4 — Native Android App (`android/`, `com.spark.dating`)**:
    - Built with Kotlin 2.3, Jetpack Compose, Material 3, Retrofit + OkHttp + Kotlinx Serialization, Coil 3, Socket.io client, DataStore, FusedLocationProvider, and Google Play Billing v7.
    - Toolchain installed in WSL Debian: OpenJDK 21 (`default-jdk`), Android CLI (`/root/.local/bin/android`), and Android SDK 35/36 (`/root/Android/Sdk`). Build with `cd android && ./gradlew testDebugUnitTest assembleDebug` (outputs `android/app/build/outputs/apk/debug/app-debug.apk`).
    - Automatic Bearer JWT + rotating refresh token authentication (`AuthNetwork.kt`, `SessionStore.kt`), real-time Socket.io presence/typing/read receipts/unread badges (`SocketManager.kt`), and Android notification channels (`PushNotificationHelper.kt`).
    - Full feature parity across `AuthScreen`, `DiscoverScreen` (draggable swipe deck, multi-photo carousel, Super Like, Profile Boost, Match modal), `MatchesScreen` (live Online/Offline dots + unread counts), `ChatScreen` (image sharing, read receipts, typing, Report/Block, contact-redaction notices, 6-free-message paywall), `ProfileScreen` (DOB dropdowns, photo grid, selfie verification), `SettingsScreen` (discovery filters, GPS capture, Play Store account deletion), and `WalletScreen` (**Google Play Billing only** for coin packs + Monthly Premium, with Debug Sandbox verification for local dev).
11. **SparkLovo Web Production Launch (`https://sparklovo.com`, Worldstream)**:
    - Uniform **SparkLovo** branding across Web, Admin Console, Emails, Legal pages, and Android app.
    - Persistent `UPLOAD_DIR` support in `src/lib/storage.ts` and `/api/uploads/[filename]` (`.gitignore` fixed to `/uploads/` so the serving route is tracked in git; `UPLOAD_DIR=/var/lib/spark-uploads` in production).
    - Resend transactional emails (`src/lib/email.ts`, `src/lib/email-verification.ts`): Welcome + 24h email verification enforced on web & mobile signup/login (`ADMIN` exempted, `/verify-email`, `/api/auth/verify-email`, `/api/auth/resend-verification`) plus password reset (`/forgot-password`, `/reset-password`).
    - Live M-Pesa Buy Goods Till (`CustomerBuyGoodsOnline`) verified in production with EAT (UTC+3) timestamps, `/api/payments/mpesa/status` polling, and Daraja `4999` still-processing handling.
    - Public legal & trust pages (`/privacy`, `/terms`, `/safety`, `/delete-account`) linked from landing page & Android Auth screen.
    - Production hardening: `trustHost: true` + `AUTH_URL`, HTTP security headers, `/api/health` DB probe, auth rate limiting, and multi-origin Socket.io CORS; deploy kit in `deploy/`.
12. **Android Production Sync (`android/`, `com.spark.dating`, SparkLovo)**:
    - Default production endpoints pointed to `https://sparklovo.com` and `https://ws.sparklovo.com`, HTTPS-only `network_security_config.xml`, and `keystore.properties` release signing support.
    - Synced `AuthScreen.kt` with email verification confirmation screen, inline resend verification button, forgot-password dialog, and Privacy/Terms/Safety links.
    - Wired `SparkFirebaseMessagingService.kt` + conditional `google-services` Gradle plugin (auto-activates killed-app FCM pushes as soon as `android/app/google-services.json` is added).
    - Release runbook in `android/RELEASE_GUIDE.md`; verified unit tests + debug APK (`sparklovo-debug.apk`).
13. **Onboarding Gate, Swipe History & Message Requests (Web + Android)**:
    - Mandatory profile-completion onboarding gate after signup & email verification (`src/lib/require-profile.ts`, Web routes/nav + Android `SparkApp.kt`/`ProfileScreen.kt`).
    - Revisit Liked / Passed profiles + direct Message Requests without waiting for a mutual match (`/api/discover/history`, `/api/message-requests`, Web + Android Discover tabs & modal).
    - Real-device Android fixes: runtime `CAMERA` permission before selfie capture, `SystemBarStyle.light` for visible status-bar icons, and `encodeDefaults = true` + clean numeric inputs in Settings.
14. **Phase 5 — Voice & Video Calling (LiveKit, Web + Android)**:
    - `add_voice_video_calls` migration (`Preference.videoCallQuality` defaulting to `"DATA_SAVER"`, `AppSetting.callCoinsPerMinute` defaulting to `10`, and `CoinTransactionType.CALL_SPEND`).
    - **Zero-recording architecture**: `src/lib/livekit.ts` mints LiveKit JWTs with `roomRecord: false` (zero recording/egress code anywhere), disclosed in `/privacy` (Section 3) and in-call `Not recorded` badges.
    - **Google Play compliance**: Explicit Accept/Decline consent (40s timeout, never auto-answer), runtime-only `CAMERA`/`RECORD_AUDIO` permissions requested only when placing/answering calls, `FLAG_KEEP_SCREEN_ON`, and 1-tap in-call **Report & Block**.
    - **Data-friendly defaults**: `DATA_SAVER` (360p @ 20fps, 300kbps) default with user-selectable `STANDARD` (480p), `HD` (720p), and `AUDIO_ONLY` options in Settings (Web & Android) and live mid-call.
    - **Monetization**: Free for Premium users; standard callers billed per minute atomically in `socket-server/index.js` (`SELECT ... FOR UPDATE` + `CALL_SPEND` ledger, low-balance warning, auto-disconnect at 0 coins; callee answers free). Price (`callCoinsPerMinute`) editable in `/admin/monetization`, plus LiveKit `.env` status card.
    - **Web & Android UI**: `src/components/call-manager.tsx` (`livekit-client`) mounted in `SocketProvider` + Voice/Video buttons in `ChatHeader`; native Android `CallScreen.kt` (`io.livekit:livekit-android:2.13.0` + JitPack) mounted globally in `SparkApp.kt` + Voice/Video buttons in `ChatScreen.kt` + `spark_calls` incoming-call FCM channel.

## Current Stage & Remaining Roadmap
- **Next Phases**:
  - **Configure LiveKit in Production** (`/var/www/spark/.env`): Add `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` (from LiveKit Cloud or self-hosted LiveKit), push latest code, and run `bash deploy/deploy-update.sh` (runs `prisma migrate deploy`).
  - **Android Play Store Release** (follow `android/RELEASE_GUIDE.md`): Drop in Firebase `google-services.json` + server `FCM_*` env vars, generate `sparklovo-release.jks` + `./gradlew bundleRelease`, configure the 7 Google Play Console SKUs + `GOOGLE_PLAY_*` env vars, and submit to Google Play Internal/Closed Testing.