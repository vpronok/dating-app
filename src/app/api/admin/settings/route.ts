import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAdmin } from "@/lib/admin"
import { getAppSettings } from "@/lib/app-settings"
import { prisma } from "@/lib/prisma"

const schema = z.object({
  photoApprovalMode: z.enum(["AUTO_APPROVE", "MANUAL_REVIEW"]).optional(),
  freeMessageLimit: z.number().int().min(0).max(1000).optional(),
  messageCoinCost: z.number().int().min(0).max(100).optional(),
  superLikeCoinCost: z.number().int().min(0).max(500).optional(),
  boostCoinCost: z.number().int().min(0).max(1000).optional(),
  boostDurationMinutes: z.number().int().min(5).max(1440).optional(),
  callCoinsPerMinute: z.number().int().min(0).max(500).optional(),
  premiumMonthlyPriceUsd: z.number().min(0.5).max(500).optional(),
  usdToKesRate: z.number().min(1).max(1000).optional(),
})

export async function GET() {
  const admin = await requireAdmin()
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  const settings = await getAppSettings()
  return NextResponse.json({ settings })
}

export async function PATCH(req: Request) {
  const admin = await requireAdmin()
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid setting values", issues: parsed.error.issues },
      { status: 400 }
    )
  }

  const data = parsed.data
  const settings = await prisma.appSetting.upsert({
    where: { id: "singleton" },
    update: data,
    create: {
      id: "singleton",
      ...data,
    },
  })

  return NextResponse.json({ settings })
}
