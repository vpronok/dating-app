import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { issueAndSendVerificationEmail } from "@/lib/email-verification"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().email(),
})

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const ipLimit = checkRateLimit(`resend-verify:ip:${ip}`, 10, 15 * 60 * 1000)
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a few minutes before retrying." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    )
  }

  const email = parsed.data.email.trim().toLowerCase()
  const emailLimit = checkRateLimit(
    `resend-verify:email:${email}`,
    3,
    15 * 60 * 1000
  )
  if (!emailLimit.allowed) {
    return NextResponse.json({ ok: true })
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true, isActive: true },
  })

  if (user && user.isActive && !user.emailVerified) {
    await issueAndSendVerificationEmail(email)
  }

  // Always return ok to prevent account enumeration
  return NextResponse.json({ ok: true })
}
