import { createHash, randomBytes } from "crypto"
import { prisma } from "@/lib/prisma"
import { sendVerificationEmail } from "@/lib/email"

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

export function verificationIdentifier(email: string): string {
  return `email-verify:${email.trim().toLowerCase()}`
}

export async function issueAndSendVerificationEmail(email: string) {
  const normalized = email.trim().toLowerCase()
  const rawToken = randomBytes(32).toString("hex")
  const tokenHash = createHash("sha256").update(rawToken).digest("hex")
  const identifier = verificationIdentifier(normalized)
  const expires = new Date(Date.now() + VERIFY_TOKEN_TTL_MS)

  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: { identifier, token: tokenHash, expires },
    }),
  ])

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "")

  const verifyUrl = `${appUrl}/verify-email?email=${encodeURIComponent(
    normalized
  )}&token=${rawToken}`

  return sendVerificationEmail(normalized, verifyUrl)
}
