import crypto from "crypto"
import jwt from "jsonwebtoken"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60 // 15 minutes
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

export type AuthUser = {
  id: string
  email: string | null
  role: string
}

function getMobileJwtSecret(): string {
  const secret = process.env.MOBILE_JWT_SECRET || process.env.AUTH_SECRET
  if (!secret) {
    throw new Error("Missing MOBILE_JWT_SECRET or AUTH_SECRET")
  }
  return secret
}

export function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex")
}

export function signAccessToken(user: {
  id: string
  email: string
  role: string
}): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      typ: "access",
    },
    getMobileJwtSecret(),
    { expiresIn: ACCESS_TOKEN_TTL_SECONDS }
  )
}

export async function issueSessionTokens(
  user: { id: string; email: string; role: string },
  deviceId?: string | null
) {
  const accessToken = signAccessToken(user)
  const rawRefresh = crypto.randomBytes(48).toString("base64url")
  const tokenHash = hashToken(rawRefresh)
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS)

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      deviceId: deviceId || null,
      expiresAt,
    },
  })

  return {
    accessToken,
    refreshToken: rawRefresh,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
    },
  }
}

export async function rotateRefreshToken(
  rawToken: string,
  deviceId?: string | null
): Promise<
  | {
      ok: true
      accessToken: string
      refreshToken: string
      expiresIn: number
      user: { id: string; email: string; role: string }
    }
  | { ok: false; error: string }
> {
  const tokenHash = hashToken(rawToken)
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: { select: { id: true, email: true, role: true, isActive: true } },
    },
  })

  if (!existing) {
    return { ok: false, error: "Invalid refresh token" }
  }

  // Replay detection: if a previously rotated/revoked token is reused, revoke all sessions for safety
  if (existing.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    return { ok: false, error: "Refresh token has been revoked" }
  }

  if (existing.expiresAt <= new Date()) {
    return { ok: false, error: "Refresh token expired" }
  }

  if (!existing.user.isActive) {
    return { ok: false, error: "Account is suspended" }
  }

  const nextRawRefresh = crypto.randomBytes(48).toString("base64url")
  const nextHash = hashToken(nextRawRefresh)
  const nextExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS)

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: existing.user.id,
        tokenHash: nextHash,
        deviceId: deviceId ?? existing.deviceId ?? null,
        expiresAt: nextExpiresAt,
      },
    }),
  ])

  const accessToken = signAccessToken(existing.user)

  return {
    ok: true,
    accessToken,
    refreshToken: nextRawRefresh,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    user: {
      id: existing.user.id,
      email: existing.user.email,
      role: existing.user.role,
    },
  }
}

export async function revokeRefreshToken(rawToken: string) {
  const tokenHash = hashToken(rawToken)
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

/**
 * Unified auth resolver for Next.js API Route Handlers:
 *  1. Checks `Authorization: Bearer <accessToken>` (Android / native mobile clients)
 *  2. Falls back to Auth.js web session cookie (`auth()`)
 */
export async function getAuthUser(req?: Request): Promise<AuthUser | null> {
  const authHeader = req?.headers.get("authorization")
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim()
    if (!token) return null
    try {
      const payload = jwt.verify(token, getMobileJwtSecret()) as {
        sub?: string
        typ?: string
      }
      if (!payload.sub || payload.typ !== "access") return null

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, role: true, isActive: true },
      })
      if (!user || !user.isActive) return null

      return { id: user.id, email: user.email, role: user.role }
    } catch {
      return null
    }
  }

  const session = await auth()
  if (!session?.user?.id) return null
  return {
    id: session.user.id,
    email: session.user.email ?? null,
    role: (session.user as { role?: string }).role ?? "MEMBER",
  }
}
