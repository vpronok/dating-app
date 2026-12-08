import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { issueSessionTokens } from "@/lib/mobile-auth"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  deviceId: z.string().max(128).optional(),
})

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const rl = checkRateLimit(`mobile-login:ip:${ip}`, 20, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 400 }
    )
  }

  const email = parsed.data.email.toLowerCase()
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      password: true,
      role: true,
      isActive: true,
      emailVerified: true,
    },
  })

  if (!user || !user.password) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    )
  }

  if (!user.isActive) {
    return NextResponse.json(
      { error: "Your account has been suspended" },
      { status: 403 }
    )
  }

  const valid = await bcrypt.compare(parsed.data.password, user.password)
  if (!valid) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    )
  }

  if (!user.emailVerified && user.role !== "ADMIN") {
    return NextResponse.json(
      {
        error:
          "Please verify your email address before signing in. Check your inbox for the SparkLovo confirmation link.",
        code: "EMAIL_NOT_VERIFIED",
      },
      { status: 403 }
    )
  }

  const tokens = await issueSessionTokens(user, parsed.data.deviceId)
  return NextResponse.json(tokens)
}
