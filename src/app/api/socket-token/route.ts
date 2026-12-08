import { NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { getAuthUser } from "@/lib/mobile-auth"

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const token = jwt.sign(
    { sub: authUser.id },
    process.env.SOCKET_JWT_SECRET!,
    { expiresIn: "1h" }
  )

  return NextResponse.json({ token })
}