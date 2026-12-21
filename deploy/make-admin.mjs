#!/usr/bin/env node
/**
 * Promotes an existing registered user to ADMIN (and marks their email verified).
 *
 * Usage (from /var/www/spark):
 *   node deploy/make-admin.mjs your-new-admin@example.com
 */

import "dotenv/config"
import pg from "pg"

const { Pool } = pg

const rawEmail = (process.argv[2] || "").trim().toLowerCase()
if (!rawEmail || !rawEmail.includes("@")) {
  console.error("Usage: node deploy/make-admin.mjs <user-email>")
  process.exit(1)
}

const dbUrl = (process.env.DATABASE_URL || "").trim()
if (!dbUrl) {
  console.error("ERROR: DATABASE_URL is not set in .env")
  process.exit(1)
}

async function main() {
  const pool = new Pool({ connectionString: dbUrl })
  try {
    const res = await pool.query(
      `UPDATE "User"
       SET role = 'ADMIN',
           "emailVerified" = COALESCE("emailVerified", NOW()),
           "isActive" = true
       WHERE LOWER(email) = $1
       RETURNING id, email, role, "emailVerified"`,
      [rawEmail]
    )

    if (res.rowCount === 0) {
      console.error(`No account found for ${rawEmail}. Sign up with that email first, then re-run this command.`)
      process.exitCode = 1
      return
    }

    const u = res.rows[0]
    console.log(`Promoted ${u.email} to ${u.role} (emailVerified: ${u.emailVerified}).`)
  } finally {
    await pool.end()
  }
}

main()
