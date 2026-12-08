import { createHash } from "crypto"
import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().email(),
  token: z.string().min(16),
  password: z.string().min(8, "Password must be at least 8 characters"),
})

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const rl = checkRateLimit(`reset-pwd:ip:${ip}`, 10, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid reset request" },
      { status: 400 }
    )
  }

  const email = parsed.data.email.trim().toLowerCase()
  const identifier = `pwd-reset:${email}`
  const tokenHash = createHash("sha256").update(parsed.data.token.trim()).digest("hex")

  const record = await prisma.verificationToken.findUnique({
    where: { identifier_token: { identifier, token: tokenHash } },
  })

  if (!record || record.expires < new Date()) {
    if (record) {
      await prisma.verificationToken.deleteMany({ where: { identifier } }).catch(() => {})
    }
    return NextResponse.json(
      { error: "This reset link is invalid or has expired. Please request a new one." },
      { status: 400 }
    )
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true },
  })
  if (!user || !user.isActive) {
    return NextResponse.json({ error: "Account not available." }, { status: 400 })
  }

  const hashedPassword = await bcrypt.hash(parsed.data.password, 12)

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    }),
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    // Revoke existing mobile refresh tokens so compromised sessions are logged out
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ])

  return NextResponse.json({ ok: true })
}
