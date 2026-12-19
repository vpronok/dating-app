export const instant = false

import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { isProfileComplete } from "@/lib/require-profile"
import AppNav from "@/components/app-nav"
import ProfileForm from "./profile-form"
import OnboardingWizard from "./onboarding-wizard"

export default async function ProfilePage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")

  const [userRecord, profile, latestVerification] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, pendingEmail: true },
    }),
    prisma.profile.findUnique({
      where: { userId: session.user.id },
      include: {
        photos: {
          orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
        },
      },
    }),
    prisma.verificationRequest.findFirst({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, selfieUrl: true },
    }),
  ])

  const isAdmin = (session.user as { role?: string }).role === "ADMIN"
  const isOnboarding = !isProfileComplete(profile)

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <AppNav isAdmin={isAdmin} onboarding={isOnboarding} />
      {isOnboarding ? (
        <main>
          <OnboardingWizard initialProfile={profile} />
        </main>
      ) : (
        <main className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-6 sm:py-8 md:pb-10">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Your Profile
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Update your personal details, photos, phone number, and account email.
            </p>
          </div>
          <ProfileForm
            initialProfile={profile}
            initialVerification={latestVerification}
            accountEmail={userRecord?.email ?? session.user.email ?? ""}
            initialPendingEmail={userRecord?.pendingEmail ?? null}
          />
        </main>
      )}
    </div>
  )
}
