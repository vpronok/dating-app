import { writeFile, mkdir } from "fs/promises"
import path from "path"
import { randomUUID } from "crypto"

const TYPE_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
}

const ALLOWED_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"])

export function isAllowedImageType(mimeType: string): boolean {
  return mimeType in TYPE_TO_EXT
}

/**
 * Resolves the persistent uploads directory.
 * In production on Linode, set UPLOAD_DIR=/var/lib/spark-uploads so uploads
 * survive code deployments and rebuilds outside the git working tree.
 */
export function getUploadsDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim()
  if (configured) {
    return path.resolve(configured)
  }
  return path.resolve(process.cwd(), "uploads")
}

export async function saveFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  const buffer = Buffer.from(bytes)

  const rawExt = path.extname(file.name).toLowerCase()
  const ext = TYPE_TO_EXT[file.type] ?? (ALLOWED_EXTS.has(rawExt) ? rawExt : ".jpg")
  const filename = `${randomUUID()}${ext}`

  const dir = getUploadsDir()
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(/*turbopackIgnore: true*/ dir, filename), buffer)

  // served by src/app/api/uploads/[filename]/route.ts
  return `/api/uploads/${filename}`
}
