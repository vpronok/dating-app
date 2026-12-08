import { unlink } from "fs/promises"
import path from "path"
import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const photo = await prisma.photo.findUnique({
    where: { id },
    include: { profile: { select: { id: true, userId: true } } },
  })
  if (!photo || photo.profile.userId !== authUser.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  await prisma.$transaction([
    prisma.photo.updateMany({
      where: { profileId: photo.profileId },
      data: { isPrimary: false },
    }),
    prisma.photo.update({
      where: { id },
      data: { isPrimary: true },
    }),
  ])

  return NextResponse.json({ ok: true })
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const photo = await prisma.photo.findUnique({
    where: { id },
    include: { profile: { select: { id: true, userId: true } } },
  })
  if (!photo || photo.profile.userId !== authUser.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  await prisma.photo.delete({ where: { id } })

  if (photo.isPrimary) {
    const nextPhoto = await prisma.photo.findFirst({
      where: { profileId: photo.profileId },
      orderBy: { order: "asc" },
    })
    if (nextPhoto) {
      await prisma.photo.update({
        where: { id: nextPhoto.id },
        data: { isPrimary: true },
      })
    }
  }

  if (photo.url.startsWith("/api/uploads/")) {
    const filename = path.basename(photo.url)
    const uploadsDir = path.resolve(process.cwd(), "uploads")
    const filePath = path.resolve(uploadsDir, filename)
    if (filePath.startsWith(uploadsDir + path.sep)) {
      await unlink(filePath).catch(() => {})
    }
  }

  return NextResponse.json({ ok: true })
}
