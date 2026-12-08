import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { isAllowedImageType, saveFile } from "@/lib/storage"

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const userId = authUser.id

  const profile = await prisma.profile.findUnique({ where: { userId } })
  if (!profile) {
    return NextResponse.json(
      { error: "Create your profile first before verifying" },
      { status: 400 }
    )
  }
  if (profile.isVerified) {
    return NextResponse.json(
      { error: "Your profile is already verified" },
      { status: 400 }
    )
  }

  const existingPending = await prisma.verificationRequest.findFirst({
    where: { userId, status: "PENDING" },
  })
  if (existingPending) {
    return NextResponse.json(
      { error: "You already have a verification request pending review" },
      { status: 409 }
    )
  }

  const formData = await req.formData()
  const file = formData.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No selfie provided" }, { status: 400 })
  }
  if (!isAllowedImageType(file.type)) {
    return NextResponse.json(
      { error: "Selfie must be a JPEG, PNG, WebP, GIF, or AVIF image" },
      { status: 400 }
    )
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Selfie image must be under 5MB" },
      { status: 400 }
    )
  }

  const selfieUrl = await saveFile(file)
  const request = await prisma.verificationRequest.create({
    data: { userId, selfieUrl },
  })

  return NextResponse.json({ request })
}
