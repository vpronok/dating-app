export const instant = false

import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { isProfileComplete } from "@/lib/require-profile"
import AppNav from "@/components/app-nav"
import ProfileForm from "./profile-form"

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
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {isOnboarding && (
          <div className="mb-6 rounded-2xl border border-pink-200 bg-gradient-to-r from-pink-50 via-rose-50 to-white p-5 shadow-xs">
            <p className="text-xs font-bold uppercase tracking-wider text-pink-600">
              Complete Your Profile to Continue
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Finish filling in your profile details first.
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Please fill in your display name, date of birth, gender,{" "}
              <strong className="text-slate-900">country</strong>, and{" "}
              <strong className="text-slate-900">city</strong> below and click{" "}
              <span className="font-semibold text-slate-900">Save profile</span> to
              unlock Discover, Video Calls, Matches, Credit, and Settings.
            </p>
          </div>
        )}
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {isOnboarding ? "Complete Your Profile" : "Your Profile"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isOnboarding
              ? "All required fields (including country and city) must be completed before using SparkLovo."
              : "Update your personal details, photos, phone number, and account email."}
          </p>
        </div>
        <ProfileForm
          initialProfile={profile}
          initialVerification={latestVerification}
          accountEmail={userRecord?.email ?? session.user.email ?? ""}
          initialPendingEmail={userRecord?.pendingEmail ?? null}
        />
      </main>
    </div>
  )
}
