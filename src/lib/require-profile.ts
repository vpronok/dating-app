import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"

export type ProfileCompletenessInput = {
  displayName?: string | null
  birthDate?: Date | string | null
  gender?: string | null
  country?: string | null
  city?: string | null
} | null | undefined

/**
 * A profile is complete only when all core personal details are provided,
 * including Country and City.
 */
export function isProfileComplete(profile: ProfileCompletenessInput): boolean {
  if (!profile) return false
  return Boolean(
    profile.displayName?.trim() &&
      profile.birthDate &&
      profile.gender?.trim() &&
      profile.country?.trim() &&
      profile.city?.trim()
  )
}

/**
 * Ensures users complete their full profile (including country and city)
 * before accessing Discover, Matches, Chat, Credit, or Settings.
 */
export async function requireProfileOrRedirect(userId: string) {
  const profile = await prisma.profile.findUnique({
    where: { userId },
    select: {
      displayName: true,
      birthDate: true,
      gender: true,
      country: true,
      city: true,
    },
  })
  if (!isProfileComplete(profile)) {
    redirect("/profile?onboarding=1")
  }
}
