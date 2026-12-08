import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import { isAllowedImageType, saveFile } from "@/lib/storage"

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: authUser.id },
  })
  if (!profile) {
    return NextResponse.json({ error: "Create your profile first" }, { status: 400 })
  }

  const formData = await req.formData()
  const file = formData.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 })
  }

  // basic validation
  if (!isAllowedImageType(file.type)) {
    return NextResponse.json(
      { error: "File must be a JPEG, PNG, WebP, GIF, or AVIF image" },
      { status: 400 }
    )
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Image must be under 5MB" }, { status: 400 })
  }

  const [url, count, settings] = await Promise.all([
    saveFile(file),
    prisma.photo.count({ where: { profileId: profile.id } }),
    getAppSettings(),
  ])

  const status =
    settings.photoApprovalMode === "AUTO_APPROVE" ? "APPROVED" : "PENDING"

  const photo = await prisma.photo.create({
    data: {
      profileId: profile.id,
      url,
      order: count,
      isPrimary: count === 0, // first photo is primary
      status,
    },
  })

  return NextResponse.json({ photo })
}