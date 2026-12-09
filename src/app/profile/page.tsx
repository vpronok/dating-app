export const instant = false

import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import AppNav from "@/components/app-nav"
import ProfileForm from "./profile-form"

export default async function ProfilePage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")

  const [profile, latestVerification] = await Promise.all([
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
  const isOnboarding = !profile

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <AppNav isAdmin={isAdmin} onboarding={isOnboarding} />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {isOnboarding && (
          <div className="mb-6 rounded-2xl border border-pink-200 bg-gradient-to-r from-pink-50 via-rose-50 to-white p-5 shadow-xs">
            <p className="text-xs font-bold uppercase tracking-wider text-pink-600">
              Step 1 of 1 · Complete Your Profile
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Welcome to SparkLovo! Tell us a little about yourself first.
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Fill in your display name, date of birth, gender, city, and bio below and click{" "}
              <span className="font-semibold text-slate-900">Save Profile</span> to unlock
              Discover, Matches, and real-time Chat.
            </p>
          </div>
        )}
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {isOnboarding ? "Set Up Your Profile" : "Your Profile"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isOnboarding
              ? "Once saved, you can add your photos and start meeting people right away."
              : "Update your photos and details to make a great first impression."}
          </p>
        </div>
        <ProfileForm
          initialProfile={profile}
          initialVerification={latestVerification}
        />
      </main>
    </div>
  )
}
