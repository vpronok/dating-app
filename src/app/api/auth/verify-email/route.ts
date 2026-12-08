import { createHash } from "crypto"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { verificationIdentifier } from "@/lib/email-verification"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().email(),
  token: z.string().min(16),
})

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const rl = checkRateLimit(`verify-email:ip:${ip}`, 20, 15 * 60 * 1000)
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
      { error: "This verification link is invalid." },
      { status: 400 }
    )
  }

  const email = parsed.data.email.trim().toLowerCase()
  const identifier = verificationIdentifier(email)
  const tokenHash = createHash("sha256")
    .update(parsed.data.token.trim())
    .digest("hex")

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true, isActive: true },
  })

  if (!user || !user.isActive) {
    return NextResponse.json(
      { error: "This verification link is invalid or expired." },
      { status: 400 }
    )
  }

  if (user.emailVerified) {
    return NextResponse.json({ ok: true, alreadyVerified: true })
  }

  const record = await prisma.verificationToken.findUnique({
    where: { identifier_token: { identifier, token: tokenHash } },
  })

  if (!record || record.expires < new Date()) {
    if (record) {
      await prisma.verificationToken
        .deleteMany({ where: { identifier } })
        .catch(() => {})
    }
    return NextResponse.json(
      {
        error:
          "This verification link has expired or is invalid. Request a fresh link below.",
      },
      { status: 400 }
    )
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: new Date() },
    }),
    prisma.verificationToken.deleteMany({ where: { identifier } }),
  ])

  return NextResponse.json({ ok: true })
}
