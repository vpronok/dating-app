import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthUser } from "@/lib/mobile-auth"

const registerSchema = z.object({
  token: z.string().min(10).max(512),
  platform: z.enum(["ANDROID", "IOS", "WEB"]).default("ANDROID"),
})

const deleteSchema = z.object({
  token: z.string().min(10).max(512),
})

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = registerSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid device token" }, { status: 400 })
  }

  const device = await prisma.deviceToken.upsert({
    where: { token: parsed.data.token },
    update: {
      userId: authUser.id,
      platform: parsed.data.platform,
    },
    create: {
      userId: authUser.id,
      token: parsed.data.token,
      platform: parsed.data.platform,
    },
  })

  return NextResponse.json({ ok: true, id: device.id })
}

export async function DELETE(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = deleteSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid device token" }, { status: 400 })
  }

  await prisma.deviceToken.deleteMany({
    where: { userId: authUser.id, token: parsed.data.token },
  })

  return NextResponse.json({ ok: true })
}
