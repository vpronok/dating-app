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

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <AppNav isAdmin={isAdmin} />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Your Profile
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Update your photos and details to make a great first impression.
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
