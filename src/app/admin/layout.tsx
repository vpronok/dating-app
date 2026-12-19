export const instant = false

import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Heart } from "lucide-react"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { ThemeToggle } from "@/components/theme-provider"
import AdminNav from "./admin-nav"
import AdminLiveRefresh from "./admin-live-refresh"

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")
  if ((session.user as { role?: string }).role !== "ADMIN") redirect("/")

  const [pendingPhotos, pendingReports, pendingVerifications, pendingPayments] =
    await Promise.all([
      prisma.photo.count({ where: { status: "PENDING" } }),
      prisma.report.count({ where: { status: "PENDING" } }),
      prisma.verificationRequest.count({ where: { status: "PENDING" } }),
      prisma.paymentTransaction.count({
        where: { status: { in: ["PENDING", "FAILED"] } },
      }),
    ])

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
      {/* Top Sticky Admin Header + Expandable Ribbon Menu */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-xs">
              <Heart className="h-4.5 w-4.5 fill-current" />
            </span>
            <div>
              <div className="text-sm font-bold leading-tight text-slate-900">
                SparkLovo Admin
              </div>
              <div className="text-[11px] text-slate-500">
                {session.user.email}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/discover"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to App</span>
              <span className="sm:hidden">App</span>
            </Link>
          </div>
        </div>

        {/* Expandable Ribbon Menu */}
        <AdminNav
          pendingPhotos={pendingPhotos}
          pendingReports={pendingReports}
          pendingVerifications={pendingVerifications}
          pendingPayments={pendingPayments}
        />
      </header>

      {/* Main Admin Content */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-7">
          <div className="mb-4 max-w-sm">
            <AdminLiveRefresh intervalMs={10000} />
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
