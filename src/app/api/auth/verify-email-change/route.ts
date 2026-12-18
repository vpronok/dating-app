import crypto from "crypto"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"

const schema = z.object({
  token: z.string().min(10),
})

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid verification link." },
      { status: 400 }
    )
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(parsed.data.token.trim())
    .digest("hex")

  const user = await prisma.user.findFirst({
    where: { pendingEmailTokenHash: tokenHash },
    select: {
      id: true,
      email: true,
      pendingEmail: true,
      pendingEmailExpiresAt: true,
    },
  })

  if (!user || !user.pendingEmail) {
    return NextResponse.json(
      { error: "This email confirmation link is invalid or has already been used." },
      { status: 400 }
    )
  }

  if (
    !user.pendingEmailExpiresAt ||
    user.pendingEmailExpiresAt.getTime() < Date.now()
  ) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        pendingEmail: null,
        pendingEmailTokenHash: null,
        pendingEmailExpiresAt: null,
      },
    })
    return NextResponse.json(
      { error: "This email confirmation link has expired. Please request a new email change from your profile." },
      { status: 400 }
    )
  }

  const conflict = await prisma.user.findFirst({
    where: { id: { not: user.id }, email: user.pendingEmail },
    select: { id: true },
  })
  if (conflict) {
    return NextResponse.json(
      { error: "That email address was already claimed by another account." },
      { status: 409 }
    )
  }

  const updatedEmail = user.pendingEmail

  await prisma.user.update({
    where: { id: user.id },
    data: {
      email: updatedEmail,
      emailVerified: new Date(),
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
    },
  })

  return NextResponse.json({
    ok: true,
    email: updatedEmail,
    message: `Your SparkLovo account email has been updated to ${updatedEmail}.`,
  })
}
