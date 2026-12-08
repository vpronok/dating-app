import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthUser, revokeRefreshToken } from "@/lib/mobile-auth"

const schema = z.object({
  refreshToken: z.string().optional(),
  deviceToken: z.string().optional(),
})

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
  }

  if (parsed.data.refreshToken) {
    await revokeRefreshToken(parsed.data.refreshToken)
  }

  if (parsed.data.deviceToken) {
    const user = await getAuthUser(req)
    if (user) {
      await prisma.deviceToken.deleteMany({
        where: { userId: user.id, token: parsed.data.deviceToken },
      })
    }
  }

  return NextResponse.json({ ok: true })
}
