#!/usr/bin/env node
/**
 * Safely clears non-admin test users and their associated records/uploads
 * from PostgreSQL before production launch.
 *
 * Usage (from /var/www/spark):
 *   Dry run (shows what will be kept vs deleted, changes nothing):
 *     node deploy/clear-test-users.mjs
 *
 *   Actually delete all non-admin test users:
 *     node deploy/clear-test-users.mjs --confirm
 *
 *   Keep specific email(s) (e.g. a Google Play reviewer account):
 *     node deploy/clear-test-users.mjs --confirm --keep=reviewer@sparklovo.com
 *
 *   Also wipe test payment/credit/swipe/chat history on kept ADMIN accounts:
 *     node deploy/clear-test-users.mjs --confirm --reset-admin-activity
 *
 *   Wipe EVERYTHING including ADMIN accounts (fresh start):
 *     node deploy/clear-test-users.mjs --confirm --include-admins
 */

import "dotenv/config"
import fs from "node:fs/promises"
import path from "node:path"
import pg from "pg"

const { Pool } = pg

const args = process.argv.slice(2)
const confirm = args.includes("--confirm")
const includeAdmins = args.includes("--include-admins")
const resetAdminActivity = args.includes("--reset-admin-activity")
const keepEmails = new Set(
  args
    .filter((a) => a.startsWith("--keep="))
    .flatMap((a) => a.slice("--keep=".length).split(","))
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
)

const dbUrl = (process.env.DATABASE_URL || "").trim()
if (!dbUrl) {
  console.error("ERROR: DATABASE_URL is not set in .env")
  process.exit(1)
}

const uploadDir =
  (process.env.UPLOAD_DIR || "").trim() || path.join(process.cwd(), "uploads")

function extractUploadFilename(url) {
  if (!url || typeof url !== "string") return null
  const match = url.match(/\/(?:api\/)?uploads\/([^/?#]+)$/)
  return match ? path.basename(match[1]) : null
}

async function main() {
  const pool = new Pool({ connectionString: dbUrl })
  const client = await pool.connect()

  try {
    const { rows: allUsers } = await client.query(`
      SELECT u.id, u.email, u.role, p."displayName", u."createdAt"
      FROM "User" u
      LEFT JOIN "Profile" p ON p."userId" = u.id
      ORDER BY u.role DESC, u."createdAt" ASC
    `)

    const kept = []
    const toDelete = []

    for (const u of allUsers) {
      const lower = String(u.email).toLowerCase()
      if (keepEmails.has(lower) || (!includeAdmins && u.role === "ADMIN")) {
        kept.push(u)
      } else {
        toDelete.push(u)
      }
    }

    console.log("\n=== SparkLovo Test User Cleanup ===")
    console.log(`Mode: ${confirm ? "LIVE DELETE (--confirm)" : "DRY RUN (no changes)"}`)
    console.log(`Upload directory: ${uploadDir}\n`)

    console.log(`Accounts to KEEP (${kept.length}):`)
    for (const u of kept) {
      console.log(`  [KEEP]   ${u.role.padEnd(6)}  ${u.email}${u.displayName ? ` (${u.displayName})` : ""}`)
    }

    console.log(`\nAccounts to DELETE (${toDelete.length}):`)
    for (const u of toDelete) {
      console.log(`  [DELETE] ${u.role.padEnd(6)}  ${u.email}${u.displayName ? ` (${u.displayName})` : ""}`)
    }

    if (toDelete.length === 0 && !resetAdminActivity) {
      console.log("\nNothing to delete. Database is already clean!")
      return
    }

    const deleteIds = toDelete.map((u) => u.id)
    const deleteIdentifiers = toDelete.map((u) => `email-verify:${String(u.email).toLowerCase()}`)
    const deleteResetIdentifiers = toDelete.map((u) => `pwd-reset:${String(u.email).toLowerCase()}`)

    // Gather uploaded files owned by users being deleted
    const filenames = new Set()
    if (deleteIds.length > 0) {
      const photoRows = await client.query(
        `SELECT ph.url FROM "Photo" ph JOIN "Profile" pr ON pr.id = ph."profileId" WHERE pr."userId" = ANY($1::text[])`,
        [deleteIds]
      )
      for (const r of photoRows.rows) {
        const fn = extractUploadFilename(r.url)
        if (fn) filenames.add(fn)
      }

      const verifRows = await client.query(
        `SELECT "selfieUrl" FROM "VerificationRequest" WHERE "userId" = ANY($1::text[])`,
        [deleteIds]
      )
      for (const r of verifRows.rows) {
        const fn = extractUploadFilename(r.selfieUrl)
        if (fn) filenames.add(fn)
      }

      const msgRows = await client.query(
        `SELECT "mediaUrl" FROM "Message" WHERE "mediaUrl" IS NOT NULL AND (
           "senderId" = ANY($1::text[])
           OR "conversationId" IN (
             SELECT c.id FROM "Conversation" c
             JOIN "Match" m ON m.id = c."matchId"
             WHERE m."userAId" = ANY($1::text[]) OR m."userBId" = ANY($1::text[])
           )
         )`,
        [deleteIds]
      )
      for (const r of msgRows.rows) {
        const fn = extractUploadFilename(r.mediaUrl)
        if (fn) filenames.add(fn)
      }
    }

    console.log(`\nAssociated uploaded image files to remove: ${filenames.size}`)
    if (resetAdminActivity) {
      console.log("Also resetting test payments, coin ledger, swipes, matches & messages on kept ADMIN accounts.")
    }

    if (!confirm) {
      console.log("\nDry run complete. Re-run with --confirm to execute:")
      console.log("  node deploy/clear-test-users.mjs --confirm")
      console.log("  (Add --keep=reviewer@sparklovo.com to preserve a Google Play reviewer account)")
      console.log("  (Add --reset-admin-activity to also clear admin test payments/revenue stats)\n")
      return
    }

    await client.query("BEGIN")

    if (deleteIds.length > 0) {
      // ON DELETE CASCADE cleans up Profile, Photo, Preference, Swipe, Match, Conversation,
      // Message, Block, Report, VerificationRequest, CoinTransaction, PaymentTransaction,
      // RefreshToken, DeviceToken, Account, and Session.
      await client.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [deleteIds])
      if (includeAdmins && kept.length === 0) {
        await client.query(`DELETE FROM "VerificationToken"`)
      } else {
        await client.query(
          `DELETE FROM "VerificationToken" WHERE identifier = ANY($1::text[]) OR expires < NOW()`,
          [[...deleteIdentifiers, ...deleteResetIdentifiers]]
        )
      }
    }

    if (resetAdminActivity) {
      const adminIds = kept.filter((u) => u.role === "ADMIN").map((u) => u.id)
      if (adminIds.length > 0) {
        await client.query(`DELETE FROM "PaymentTransaction" WHERE "userId" = ANY($1::text[])`, [adminIds])
        await client.query(`DELETE FROM "CoinTransaction" WHERE "userId" = ANY($1::text[])`, [adminIds])
        await client.query(`DELETE FROM "Swipe" WHERE "swiperId" = ANY($1::text[]) OR "swipeeId" = ANY($1::text[])`, [adminIds])
        await client.query(`DELETE FROM "Match" WHERE "userAId" = ANY($1::text[]) OR "userBId" = ANY($1::text[])`, [adminIds])
        await client.query(`DELETE FROM "Report" WHERE "reporterId" = ANY($1::text[]) OR "reportedId" = ANY($1::text[])`, [adminIds])
        await client.query(`DELETE FROM "Block" WHERE "blockerId" = ANY($1::text[]) OR "blockedId" = ANY($1::text[])`, [adminIds])
        await client.query(
          `UPDATE "User" SET "coinBalance" = 0, "freeMessagesUsed" = 0, "premiumUntil" = NULL, "boostedUntil" = NULL WHERE id = ANY($1::text[])`,
          [adminIds]
        )
      }
    }

    await client.query("COMMIT")

    // Remove orphaned upload files on disk (best-effort)
    let removedFiles = 0
    for (const fn of filenames) {
      const fullPath = path.join(uploadDir, fn)
      try {
        await fs.unlink(fullPath)
        removedFiles += 1
      } catch {
        // already deleted or missing
      }
    }

    // Print final clean DB counts
    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM "User")::int AS users,
        (SELECT COUNT(*) FROM "Profile")::int AS profiles,
        (SELECT COUNT(*) FROM "Photo")::int AS photos,
        (SELECT COUNT(*) FROM "Match")::int AS matches,
        (SELECT COUNT(*) FROM "Message")::int AS messages,
        (SELECT COUNT(*) FROM "PaymentTransaction")::int AS payments
    `)
    const c = counts.rows[0]

    console.log(`\nDone! Deleted ${toDelete.length} test user(s) and removed ${removedFiles} upload file(s).`)
    console.log(
      `Remaining DB totals -> Users: ${c.users}, Profiles: ${c.profiles}, Photos: ${c.photos}, Matches: ${c.matches}, Messages: ${c.messages}, Payments: ${c.payments}\n`
    )
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error("Cleanup failed (rolled back):", err)
    process.exitCode = 1
  } finally {
    client.release()
    await pool.end()
  }
}

main()
