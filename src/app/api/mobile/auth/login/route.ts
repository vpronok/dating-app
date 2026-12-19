import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { issueSessionTokens } from "@/lib/mobile-auth"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"
import { findUserByLoginIdentifier } from "@/lib/phone-auth"

const schema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    email: z.string().trim().min(3).optional(),
    phoneNumber: z.string().trim().min(7).optional(),
    password: z.string().min(8),
    deviceId: z.string().max(128).optional(),
  })
  .refine((d) => Boolean(d.identifier || d.email || d.phoneNumber), {
    message: "Email or phone number is required",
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
      { error: "Invalid email/phone number or password" },
      { status: 400 }
    )
  }

  const rawIdentifier =
    parsed.data.identifier ?? parsed.data.phoneNumber ?? parsed.data.email ?? ""
  const { user, ambiguous } = await findUserByLoginIdentifier(rawIdentifier)

  if (ambiguous) {
    return NextResponse.json(
      {
        error:
          "Multiple accounts share this phone number. Please sign in with your email address.",
      },
      { status: 409 }
    )
  }

  if (!user || !user.password) {
    return NextResponse.json(
      { error: "Invalid email/phone number or password" },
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
      { error: "Invalid email/phone number or password" },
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
