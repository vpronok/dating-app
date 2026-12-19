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
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900 lg:flex-row">
      {/* Persistent Desktop Left Sidebar / Compact Mobile Header + Expandable Ribbon */}
      <aside className="sticky top-0 z-30 border-b border-slate-200/80 bg-white lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 py-3.5 lg:border-b lg:border-slate-100 lg:px-5 lg:py-4">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-xs">
              <Heart className="h-4.5 w-4.5 fill-current" />
            </span>
            <div>
              <div className="text-sm font-bold leading-tight text-slate-900">
                SparkLovo Admin
              </div>
              <div className="text-[11px] text-slate-500">Moderation Console</div>
            </div>
          </Link>

          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link
              href="/discover"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 lg:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>App</span>
            </Link>
          </div>
        </div>

        <div className="px-3 pb-3 lg:flex-1 lg:overflow-y-auto lg:p-4">
          <AdminLiveRefresh intervalMs={10000} />
          <AdminNav
            pendingPhotos={pendingPhotos}
            pendingReports={pendingReports}
            pendingVerifications={pendingVerifications}
            pendingPayments={pendingPayments}
          />
        </div>

        <div className="hidden border-t border-slate-100 p-4 lg:block">
          <div className="mb-3 rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Signed in as
            </div>
            <div className="mt-0.5 truncate text-xs font-semibold text-slate-700">
              {session.user.email}
            </div>
          </div>
          <Link
            href="/discover"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dating App</span>
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  )
}
