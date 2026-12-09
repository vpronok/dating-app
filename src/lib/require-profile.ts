import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"

/**
 * Ensures newly signed-up & verified users complete their profile
 * before accessing Discover, Matches, Chat, Wallet, or Settings.
 */
export async function requireProfileOrRedirect(userId: string) {
  const profile = await prisma.profile.findUnique({
    where: { userId },
    select: { id: true },
  })
  if (!profile) {
    redirect("/profile?onboarding=1")
  }
}
