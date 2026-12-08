import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAdmin } from "@/lib/admin"
import { prisma } from "@/lib/prisma"

const schema = z.object({ action: z.enum(["approve", "reject"]) })

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin()
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  const { id } = await params
  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  }

  const existing = await prisma.verificationRequest.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const nextStatus = parsed.data.action === "approve" ? "APPROVED" : "REJECTED"

  if (nextStatus === "APPROVED") {
    await prisma.$transaction([
      prisma.verificationRequest.update({
        where: { id },
        data: { status: "APPROVED", reviewedAt: new Date() },
      }),
      prisma.profile.updateMany({
        where: { userId: existing.userId },
        data: { isVerified: true },
      }),
    ])
  } else {
    await prisma.verificationRequest.update({
      where: { id },
      data: { status: "REJECTED", reviewedAt: new Date() },
    })
  }

  return NextResponse.json({ ok: true })
}
