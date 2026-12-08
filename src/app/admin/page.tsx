export const instant = false

import Link from "next/link"
import { connection } from "next/server"
import { ArrowRight } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import PhotoApprovalToggle from "./photo-approval-toggle"

export default async function AdminDashboard() {
  await connection()
  const [
    pendingReports,
    pendingPhotos,
    totalUsers,
    totalMatches,
    suspended,
    settings,
    recentReports,
    recentPhotos,
  ] = await Promise.all([
    prisma.report.count({ where: { status: "PENDING" } }),
    prisma.photo.count({ where: { status: "PENDING" } }),
    prisma.user.count(),
    prisma.match.count(),
    prisma.user.count({ where: { isActive: false } }),
    getAppSettings(),
    prisma.report.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        reporter: { include: { profile: true } },
        reported: { include: { profile: true } },
      },
    }),
    prisma.photo.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { profile: { include: { user: true } } },
    }),
  ])

  const stats = [
    {
      label: "Pending reports",
      value: pendingReports,
      href: "/admin/reports",
      accent: pendingReports > 0 ? "text-red-600" : "text-slate-900",
      dot: "bg-red-500",
    },
    {
      label: "Pending photos",
      value: pendingPhotos,
      href: "/admin/photos?status=PENDING",
      accent: pendingPhotos > 0 ? "text-amber-600" : "text-slate-900",
      dot: "bg-amber-500",
    },
    {
      label: "Total users",
      value: totalUsers,
      href: "/admin/users",
      accent: "text-slate-900",
      dot: "bg-blue-500",
    },
    {
      label: "Total matches",
      value: totalMatches,
      href: "/admin/users",
      accent: "text-pink-600",
      dot: "bg-pink-500",
    },
    {
      label: "Suspended users",
      value: suspended,
      href: "/admin/users",
      accent: suspended > 0 ? "text-rose-600" : "text-slate-900",
      dot: "bg-slate-400",
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Dashboard Overview
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor platform activity, configure moderation rules, and handle user reports.
        </p>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-pink-200 hover:shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                {s.label}
              </span>
              <span className={`h-2 w-2 rounded-full ${s.dot}`} />
            </div>
            <div className={`mt-2 text-3xl font-bold ${s.accent}`}>
              {s.value}
            </div>
          </Link>
        ))}
      </div>

      {/* Photo Approval Mode Setting */}
      <PhotoApprovalToggle
        initialMode={settings.photoApprovalMode}
        pendingCount={pendingPhotos}
      />

      {/* Desktop Two-Column Activity Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recent Photos */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Photo Uploads
            </h2>
            <Link
              href="/admin/photos"
              className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 hover:text-pink-700"
            >
              <span>Manage photos</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentPhotos.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              No photos uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {recentPhotos.map((p) => (
                <Link
                  key={p.id}
                  href={`/admin/photos?status=${p.status}`}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                >
                  <img
                    src={p.url}
                    alt={p.profile.displayName}
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                  <span
                    className={`absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs ${
                      p.status === "APPROVED"
                        ? "bg-emerald-600/90"
                        : p.status === "REJECTED"
                          ? "bg-red-600/90"
                          : "bg-amber-500/90"
                    }`}
                  >
                    {p.status}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-2 py-1.5 text-[11px] font-medium text-white">
                    {p.profile.displayName}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent Reports */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Reports
            </h2>
            <Link
              href="/admin/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 hover:text-pink-700"
            >
              <span>View all reports</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentReports.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              No user reports yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentReports.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 text-sm">
                    <div className="truncate font-medium text-slate-900">
                      {r.reported.profile?.displayName ?? r.reported.email}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {r.reason.replaceAll("_", " ")} · by{" "}
                      {r.reporter.profile?.displayName ?? r.reporter.email}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      r.status === "PENDING"
                        ? "bg-amber-100 text-amber-800"
                        : r.status === "ACTIONED"
                          ? "bg-red-100 text-red-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
