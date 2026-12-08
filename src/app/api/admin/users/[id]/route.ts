import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAdmin } from "@/lib/admin"
import { prisma } from "@/lib/prisma"

const schema = z.object({ action: z.enum(["suspend", "activate"]) })

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin()
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })

  const { id } = await params
  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) return NextResponse.json({ error: "Invalid" }, { status: 400 })

  if (id === admin.userId && parsed.data.action === "suspend") {
    return NextResponse.json({ error: "Cannot suspend your own account" }, { status: 400 })
  }

  const target = await prisma.user.findUnique({ where: { id }, select: { id: true } })
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 })

  await prisma.user.update({
    where: { id },
    data: { isActive: parsed.data.action === "activate" },
  })

  return NextResponse.json({ ok: true })
}
