import { createHash, randomBytes } from "crypto"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { sendPasswordResetEmail } from "@/lib/email"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().email(),
})

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000 // 1 hour

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const ipLimit = checkRateLimit(`forgot-pwd:ip:${ip}`, 10, 15 * 60 * 1000)
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many reset requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 })
  }

  const email = parsed.data.email.trim().toLowerCase()
  const emailLimit = checkRateLimit(`forgot-pwd:email:${email}`, 3, 15 * 60 * 1000)
  if (!emailLimit.allowed) {
    // Still return generic ok to prevent account enumeration
    return NextResponse.json({ ok: true })
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, isActive: true },
  })

  if (user && user.isActive) {
    const rawToken = randomBytes(32).toString("hex")
    const tokenHash = createHash("sha256").update(rawToken).digest("hex")
    const identifier = `pwd-reset:${email}`
    const expires = new Date(Date.now() + RESET_TOKEN_TTL_MS)

    await prisma.$transaction([
      prisma.verificationToken.deleteMany({ where: { identifier } }),
      prisma.verificationToken.create({
        data: { identifier, token: tokenHash, expires },
      }),
    ])

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")
    const resetUrl = `${appUrl}/reset-password?email=${encodeURIComponent(email)}&token=${rawToken}`

    await sendPasswordResetEmail(email, resetUrl)
  }

  // Always return ok to avoid leaking whether an account exists
  return NextResponse.json({ ok: true })
}
