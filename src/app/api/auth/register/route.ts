import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { issueAndSendVerificationEmail } from "@/lib/email-verification"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
})

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const rl = checkRateLimit(`register:ip:${ip}`, 10, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 })
  }

  const email = parsed.data.email.toLowerCase()
  const { password } = parsed.data

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json({ error: "Email already registered" }, { status: 409 })
  }

  const hashed = await bcrypt.hash(password, 12)
  const user = await prisma.user.create({
    data: { email, password: hashed },
  })

  const emailResult = await issueAndSendVerificationEmail(user.email)
  if (!emailResult.ok) {
    console.error("Failed to send signup verification email:", emailResult.error)
  }

  return NextResponse.json(
    { id: user.id, email: user.email, requiresVerification: true },
    { status: 201 }
  )
}
