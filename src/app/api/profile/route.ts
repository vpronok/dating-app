import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { containsContactInfo, hasPaidContactAccess } from "@/lib/contact-filter"

const profileSchema = z.object({
  displayName: z.string().min(1).max(50),
  bio: z.string().max(500).optional(),
  birthDate: z.string(), // ISO date from the form
  gender: z.string().min(1),
  city: z.string().optional(),
  country: z.string().max(80).optional(),
  interests: z.array(z.string()).default([]),
})

export async function GET(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: authUser.id },
    include: { photos: { orderBy: [{ isPrimary: "desc" }, { order: "asc" }] } },
  })

  return NextResponse.json({ profile })
}

export async function PUT(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json()
  const parsed = profileSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", issues: parsed.error.issues }, { status: 400 })
  }

  const data = parsed.data
  const birthDate = new Date(data.birthDate)

  // enforce 18+
  const age = (Date.now() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25)
  if (age < 18) {
    return NextResponse.json({ error: "You must be at least 18" }, { status: 400 })
  }

  // Prevent free / 0-coin users from bypassing chat restrictions via bio or display name
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { coinBalance: true, premiumUntil: true },
  })
  if (
    (!user || !hasPaidContactAccess(user)) &&
    (containsContactInfo(data.displayName) ||
      (data.bio ? containsContactInfo(data.bio) : false))
  ) {
    return NextResponse.json(
      {
        error:
          "Sharing phone numbers or social handles in your profile requires coins or Premium.",
      },
      { status: 400 }
    )
  }

  const normalizedGender = data.gender.trim().toLowerCase()
  const normalizedCountry = data.country?.trim() || null

  const profile = await prisma.profile.upsert({
    where: { userId: authUser.id },
    update: {
      displayName: data.displayName,
      bio: data.bio,
      birthDate,
      gender: normalizedGender,
      city: data.city,
      country: normalizedCountry,
      interests: data.interests,
    },
    create: {
      userId: authUser.id,
      displayName: data.displayName,
      bio: data.bio,
      birthDate,
      gender: normalizedGender,
      city: data.city,
      country: normalizedCountry,
      interests: data.interests,
    },
  })

  return NextResponse.json({ profile })
}