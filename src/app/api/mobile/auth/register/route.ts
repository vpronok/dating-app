import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { issueAndSendVerificationEmail } from "@/lib/email-verification"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  deviceId: z.string().max(128).optional(),
})

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const rl = checkRateLimit(`mobile-register:ip:${ip}`, 10, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a valid email and a password of at least 8 characters." },
      { status: 400 }
    )
  }

  const email = parsed.data.email.toLowerCase()
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json(
      { error: "Email already registered" },
      { status: 409 }
    )
  }

  const hashed = await bcrypt.hash(parsed.data.password, 12)
  const user = await prisma.user.create({
    data: { email, password: hashed },
    select: { id: true, email: true, role: true },
  })

  await issueAndSendVerificationEmail(user.email)

  return NextResponse.json(
    {
      error:
        "Account created! Please check your email and click the SparkLovo confirmation link before signing in.",
      code: "EMAIL_NOT_VERIFIED",
      requiresVerification: true,
    },
    { status: 403 }
  )
}
