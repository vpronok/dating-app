import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin"
import { prisma } from "@/lib/prisma"

export async function POST() {
  const admin = await requireAdmin()
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  const result = await prisma.photo.updateMany({
    where: { status: "PENDING" },
    data: { status: "APPROVED" },
  })

  return NextResponse.json({ ok: true, count: result.count })
}
