export const instant = false

import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { requireProfileOrRedirect } from "@/lib/require-profile"
import AppNav from "@/components/app-nav"
import SettingsForm from "./settings-form"

export default async function SettingsPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")
  await requireProfileOrRedirect(session.user.id)
  const isAdmin = (session.user as { role?: string }).role === "ADMIN"

  const [pref, profile] = await Promise.all([
    prisma.preference.findUnique({ where: { userId: session.user.id } }),
    prisma.profile.findUnique({
      where: { userId: session.user.id },
      select: {
        latitude: true,
        longitude: true,
        city: true,
        locationUpdatedAt: true,
      },
    }),
  ])

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <AppNav isAdmin={isAdmin} />
      <main className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6 sm:py-8 md:pb-10">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Settings & Preferences
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Fine-tune who appears in Find your Match and keep your location up to date.
          </p>
        </div>

        <SettingsForm
          initialPref={
            pref
              ? {
                  minAge: pref.minAge,
                  maxAge: pref.maxAge,
                  maxDistanceKm: pref.maxDistanceKm,
                  seekingGenders: pref.seekingGenders,
                  videoCallQuality: pref.videoCallQuality,
                }
              : null
          }
          initialLocation={
            profile
              ? {
                  latitude: profile.latitude,
                  longitude: profile.longitude,
                  city: profile.city,
                  locationUpdatedAt: profile.locationUpdatedAt
                    ? profile.locationUpdatedAt.toISOString()
                    : null,
                }
              : null
          }
        />
      </main>
    </div>
  )
}
