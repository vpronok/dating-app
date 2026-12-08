import { unlink } from "fs/promises"
import path from "path"
import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthUser } from "@/lib/mobile-auth"

const schema = z.object({
  password: z.string().min(1).optional(),
})

/**
 * Self-service account deletion (required by Google Play Store policy).
 * Cascades profile, photos, swipes, matches, conversations, messages, tokens, and ledger rows.
 */
export async function DELETE(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    include: {
      profile: { include: { photos: { select: { url: true } } } },
      verificationRequests: { select: { selfieUrl: true } },
    },
  })
  if (!user) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 })
  }

  if (user.password) {
    if (!parsed.data.password) {
      return NextResponse.json(
        { error: "Password confirmation is required to delete your account" },
        { status: 400 }
      )
    }
    const valid = await bcrypt.compare(parsed.data.password, user.password)
    if (!valid) {
      return NextResponse.json({ error: "Incorrect password" }, { status: 403 })
    }
  }

  const localUrls = [
    ...(user.profile?.photos.map((p) => p.url) ?? []),
    ...user.verificationRequests.map((v) => v.selfieUrl),
  ]

  await prisma.user.delete({ where: { id: authUser.id } })

  // Best-effort cleanup of local uploaded files
  const uploadsDir = path.resolve(process.cwd(), "uploads")
  for (const url of localUrls) {
    if (!url.startsWith("/api/uploads/")) continue
    const filePath = path.resolve(uploadsDir, path.basename(url))
    if (filePath.startsWith(uploadsDir + path.sep)) {
      await unlink(filePath).catch(() => {})
    }
  }

  return NextResponse.json({ ok: true })
}
