import { readFile } from "fs/promises"
import path from "path"
import { NextResponse } from "next/server"
import { getUploadsDir } from "@/lib/storage"

const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
}

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params

  if (
    !filename ||
    !SAFE_FILENAME_RE.test(filename) ||
    filename.includes("..") ||
    path.basename(filename) !== filename
  ) {
    return new NextResponse("Invalid filename", { status: 400 })
  }

  const ext = path.extname(filename).toLowerCase()
  const contentType = MIME_TYPES[ext]
  if (!contentType) {
    return new NextResponse("Unsupported file type", { status: 400 })
  }

  const uploadsDir = getUploadsDir()
  const filePath = path.resolve(/*turbopackIgnore: true*/ uploadsDir, filename)

  if (!filePath.startsWith(uploadsDir + path.sep)) {
    return new NextResponse("Invalid path", { status: 400 })
  }

  try {
    const data = await readFile(filePath)
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return new NextResponse("Not found", { status: 404 })
    }
    return new NextResponse("Failed to read file", { status: 500 })
  }
}
