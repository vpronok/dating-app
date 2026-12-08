import { NextResponse } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { isAllowedImageType, saveFile } from "@/lib/storage"

export async function POST(req: Request) {
  const authUser = await getAuthUser(req)
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const formData = await req.formData()
  const file = formData.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 })
  }
  if (!isAllowedImageType(file.type)) {
    return NextResponse.json(
      { error: "File must be a JPEG, PNG, WebP, GIF, or AVIF image" },
      { status: 400 }
    )
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Image must be under 5MB" }, { status: 400 })
  }

  const url = await saveFile(file)
  return NextResponse.json({ url })
}