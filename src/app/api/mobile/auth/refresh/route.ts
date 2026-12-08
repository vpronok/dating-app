import { NextResponse } from "next/server"
import { z } from "zod"
import { rotateRefreshToken } from "@/lib/mobile-auth"

const schema = z.object({
  refreshToken: z.string().min(10),
  deviceId: z.string().max(128).optional(),
})

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing refresh token" }, { status: 400 })
  }

  const result = await rotateRefreshToken(
    parsed.data.refreshToken,
    parsed.data.deviceId
  )
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 401 })
  }

  return NextResponse.json({
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    expiresIn: result.expiresIn,
    user: result.user,
  })
}
