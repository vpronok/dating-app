import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { containsContactInfo, hasPaidContactAccess } from "@/lib/contact-filter"
import { normalizePhoneKey } from "@/lib/phone-auth"

const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Display name is required").max(50),
  bio: z.string().max(500).optional(),
  birthDate: z.string().min(1, "Date of birth is required"),
  gender: z.string().trim().min(1, "Gender is required"),
  country: z.string().trim().min(1, "Country is required").max(80),
  city: z.string().trim().min(1, "City is required").max(80),
  phoneNumber: z.string().trim().max(30).optional().nullable(),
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

  const body = await req.json().catch(() => null)
  const parsed = profileSchema.safeParse(body)
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid input"
    return NextResponse.json(
      { error: firstIssue, issues: parsed.error.issues },
      { status: 400 }
    )
  }

  const data = parsed.data
  const birthDate = new Date(data.birthDate)
  if (Number.isNaN(birthDate.getTime())) {
    return NextResponse.json({ error: "Invalid birth date" }, { status: 400 })
  }

  // enforce 18+
  const age = (Date.now() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25)
  if (age < 18) {
    return NextResponse.json({ error: "You must be at least 18" }, { status: 400 })
  }

  // Prevent free / 0-coin users from bypassing chat restrictions via public bio or display name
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
          "Sharing phone numbers or social handles in your public bio or display name requires coins or Premium.",
      },
      { status: 400 }
    )
  }

  const normalizedGender = data.gender.trim().toLowerCase()
  const normalizedPhone = data.phoneNumber?.trim() || null
  if (normalizedPhone && !/^[+\d][\d\s\-()]{6,24}$/.test(normalizedPhone)) {
    return NextResponse.json(
      { error: "Enter a valid phone number (e.g. +254712345678 or 0712345678)" },
      { status: 400 }
    )
  }

  if (normalizedPhone) {
    const myPhoneKey = normalizePhoneKey(normalizedPhone)
    const otherPhones = await prisma.profile.findMany({
      where: { userId: { not: authUser.id }, phoneNumber: { not: null } },
      select: { phoneNumber: true },
    })
    const duplicate = otherPhones.some(
      (p) => p.phoneNumber && normalizePhoneKey(p.phoneNumber) === myPhoneKey
    )
    if (duplicate) {
      return NextResponse.json(
        { error: "This phone number is already linked to another account." },
        { status: 409 }
      )
    }
  }

  const profile = await prisma.profile.upsert({
    where: { userId: authUser.id },
    update: {
      displayName: data.displayName,
      bio: data.bio,
      birthDate,
      gender: normalizedGender,
      city: data.city,
      country: data.country,
      phoneNumber: normalizedPhone,
      interests: data.interests,
    },
    create: {
      userId: authUser.id,
      displayName: data.displayName,
      bio: data.bio,
      birthDate,
      gender: normalizedGender,
      city: data.city,
      country: data.country,
      phoneNumber: normalizedPhone,
      interests: data.interests,
    },
  })

  return NextResponse.json({ profile })
}
