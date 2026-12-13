import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"

const schema = z.object({
  minAge: z.number().int().min(18).max(99),
  maxAge: z.number().int().min(18).max(99),
  maxDistanceKm: z.number().int().min(1).max(500),
  seekingGenders: z.array(z.string()).default([]),
  videoCallQuality: z
    .enum(["DATA_SAVER", "STANDARD", "HD", "AUDIO_ONLY"])
    .optional(),
})

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const pref = await prisma.preference.findUnique({
    where: { userId: authUser.id },
  })
  return NextResponse.json({ preference: pref })
}

export async function PUT(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 })
  }
  const d = parsed.data
  if (d.minAge > d.maxAge) {
    return NextResponse.json({ error: "Min age cannot exceed max age" }, { status: 400 })
  }

  const pref = await prisma.preference.upsert({
    where: { userId: authUser.id },
    update: {
      minAge: d.minAge,
      maxAge: d.maxAge,
      maxDistanceKm: d.maxDistanceKm,
      seekingGenders: d.seekingGenders,
      ...(d.videoCallQuality ? { videoCallQuality: d.videoCallQuality } : {}),
    },
    create: {
      userId: authUser.id,
      minAge: d.minAge,
      maxAge: d.maxAge,
      maxDistanceKm: d.maxDistanceKm,
      seekingGenders: d.seekingGenders,
      videoCallQuality: d.videoCallQuality ?? "DATA_SAVER",
    },
  })
  return NextResponse.json({ preference: pref })
}
