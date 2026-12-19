import { prisma } from "@/lib/prisma"

/**
 * Strips formatting from a phone number and normalizes common local East Africa /
 * Kenya formats (e.g. 0712345678, +254 712 345 678, 254712345678, 712345678)
 * to a consistent digits-only comparison key.
 */
export function normalizePhoneKey(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  if (!digits) return ""

  // Handle Kenyan local 10-digit mobile numbers: 07XXXXXXXX or 01XXXXXXXX -> 2547XXXXXXXX / 2541XXXXXXXX
  if (digits.length === 10 && (digits.startsWith("07") || digits.startsWith("01"))) {
    return `254${digits.slice(1)}`
  }
  // Handle 9-digit Kenyan mobile numbers without leading 0: 7XXXXXXXX or 1XXXXXXXX
  if (digits.length === 9 && (digits.startsWith("7") || digits.startsWith("1"))) {
    return `254${digits}`
  }
  // Strip international 00 prefix (e.g. 002547...)
  if (digits.startsWith("00") && digits.length > 9) {
    return digits.slice(2)
  }
  return digits
}

export type LoginUserRecord = {
  id: string
  email: string
  password: string | null
  role: string
  isActive: boolean
  emailVerified: Date | null
}

/**
 * Finds a user by either email address OR profile phone number.
 */
export async function findUserByLoginIdentifier(
  rawIdentifier: string
): Promise<{ user: LoginUserRecord | null; ambiguous?: boolean }> {
  const trimmed = rawIdentifier.trim()
  if (!trimmed) return { user: null }

  if (trimmed.includes("@")) {
    const user = await prisma.user.findUnique({
      where: { email: trimmed.toLowerCase() },
      select: {
        id: true,
        email: true,
        password: true,
        role: true,
        isActive: true,
        emailVerified: true,
      },
    })
    return { user }
  }

  const targetKey = normalizePhoneKey(trimmed)
  if (targetKey.length < 7) {
    return { user: null }
  }

  const profiles = await prisma.profile.findMany({
    where: { phoneNumber: { not: null } },
    select: {
      phoneNumber: true,
      user: {
        select: {
          id: true,
          email: true,
          password: true,
          role: true,
          isActive: true,
          emailVerified: true,
        },
      },
    },
  })

  const matches = profiles.filter(
    (p) => p.phoneNumber && normalizePhoneKey(p.phoneNumber) === targetKey
  )

  if (matches.length === 0) return { user: null }
  if (matches.length > 1) return { user: null, ambiguous: true }
  return { user: matches[0].user }
}
