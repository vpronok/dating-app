import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAdmin } from "@/lib/admin"
import { completePaymentTransaction } from "@/lib/payments/fulfillment"

const schema = z.object({
  externalRef: z.string().max(120).optional(),
  reason: z.string().max(300).optional(),
})

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin()
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 })
  }

  const res = await completePaymentTransaction(id, {
    status: "MANUALLY_CREDITED",
    grantedByAdminId: admin.userId,
    externalRef: parsed.data.externalRef?.trim() || undefined,
    reason:
      parsed.data.reason?.trim() ||
      "Manually verified & credited by admin after gateway review",
  })

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 404 })
  }

  return NextResponse.json({
    ok: true,
    alreadyCompleted: res.alreadyCompleted,
    payment: res.payment,
  })
}
