import crypto from "crypto"
import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { sendEmailChangeVerificationEmail } from "@/lib/email"

const requestSchema = z.object({
  newEmail: z.string().trim().email("Enter a valid email address").max(160),
  currentPassword: z.string().min(1, "Enter your current password to confirm"),
})

function resolvePublicOrigin(req: Request): string {
  const envOrigin = process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL
  if (envOrigin) return envOrigin.replace(/\/$/, "")
  const u = new URL(req.url)
  return `${u.protocol}//${u.host}`
}

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    )
  }

  const newEmail = parsed.data.newEmail.toLowerCase()
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { id: true, email: true, password: true },
  })
  if (!user) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 })
  }

  if (user.email.toLowerCase() === newEmail) {
    return NextResponse.json(
      { error: "That is already your current email address." },
      { status: 400 }
    )
  }

  if (!user.password) {
    return NextResponse.json(
      { error: "Password verification is not available on this account." },
      { status: 400 }
    )
  }

  const passwordValid = await bcrypt.compare(
    parsed.data.currentPassword,
    user.password
  )
  if (!passwordValid) {
    return NextResponse.json(
      { error: "Incorrect current password." },
      { status: 401 }
    )
  }

  const existing = await prisma.user.findFirst({
    where: {
      id: { not: user.id },
      OR: [{ email: newEmail }, { pendingEmail: newEmail }],
    },
    select: { id: true },
  })
  if (existing) {
    return NextResponse.json(
      { error: "This email address is already in use by another account." },
      { status: 409 }
    )
  }

  const rawToken = crypto.randomBytes(32).toString("hex")
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex")
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)

  await prisma.user.update({
    where: { id: user.id },
    data: {
      pendingEmail: newEmail,
      pendingEmailTokenHash: tokenHash,
      pendingEmailExpiresAt: expiresAt,
    },
  })

  const verifyUrl = `${resolvePublicOrigin(req)}/verify-email-change?token=${encodeURIComponent(rawToken)}`
  const mail = await sendEmailChangeVerificationEmail(newEmail, verifyUrl)
  if (!mail.ok) {
    return NextResponse.json(
      {
        error:
          mail.error ??
          "Could not send verification email to the new address. Please try again.",
      },
      { status: 500 }
    )
  }

  return NextResponse.json({
    ok: true,
    pendingEmail: newEmail,
    message: `Verification link sent to ${newEmail}. Your email will update once you confirm it.`,
  })
}

export async function DELETE(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  await prisma.user.update({
    where: { id: authUser.id },
    data: {
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
    },
  })

  return NextResponse.json({ ok: true })
}
