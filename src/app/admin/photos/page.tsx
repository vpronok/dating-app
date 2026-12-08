export const instant = false

import Link from "next/link"
import { connection } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAppSettings } from "@/lib/app-settings"
import PhotoApprovalToggle from "../photo-approval-toggle"
import PhotoActions from "./photo-actions"

type FilterStatus = "PENDING" | "APPROVED" | "REJECTED" | "ALL"

export default async function AdminPhotos({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  await connection()
  const { status: rawStatus } = await searchParams

  const [settings, pendingCount, approvedCount, rejectedCount] =
    await Promise.all([
      getAppSettings(),
      prisma.photo.count({ where: { status: "PENDING" } }),
      prisma.photo.count({ where: { status: "APPROVED" } }),
      prisma.photo.count({ where: { status: "REJECTED" } }),
    ])

  const totalCount = pendingCount + approvedCount + rejectedCount

  const allowed: FilterStatus[] = ["PENDING", "APPROVED", "REJECTED", "ALL"]
  const requested = rawStatus?.toUpperCase() as FilterStatus | undefined
  const activeFilter: FilterStatus =
    requested && allowed.includes(requested)
      ? requested
      : pendingCount > 0 || settings.photoApprovalMode === "MANUAL_REVIEW"
        ? "PENDING"
        : "ALL"

  const photos = await prisma.photo.findMany({
    where: activeFilter === "ALL" ? {} : { status: activeFilter },
    orderBy: { createdAt: activeFilter === "PENDING" ? "asc" : "desc" },
    include: { profile: { include: { user: true } } },
    take: 100,
  })

  const tabs: { key: FilterStatus; label: string; count: number }[] = [
    { key: "PENDING", label: "Pending", count: pendingCount },
    { key: "APPROVED", label: "Approved", count: approvedCount },
    { key: "REJECTED", label: "Rejected", count: rejectedCount },
    { key: "ALL", label: "All", count: totalCount },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Photo Moderation
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Control how newly uploaded photos are handled and moderate any user photo.
        </p>
      </div>

      <PhotoApprovalToggle
        initialMode={settings.photoApprovalMode}
        pendingCount={pendingCount}
      />

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const active = activeFilter === t.key
            return (
              <Link
                key={t.key}
                href={`/admin/photos?status=${t.key}`}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.count}
                </span>
              </Link>
            )
          })}
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-base font-semibold text-slate-900">
            No {activeFilter === "ALL" ? "" : activeFilter.toLowerCase() + " "}photos
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {activeFilter === "PENDING" &&
            settings.photoApprovalMode === "AUTO_APPROVE"
              ? "Automatic approval is enabled — new uploads are approved immediately."
              : "Nothing to review in this view right now."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {photos.map((p) => (
            <div
              key={p.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition hover:shadow-sm"
            >
              <div className="relative aspect-[4/3] w-full bg-slate-100">
                <img
                  src={p.url}
                  alt={p.profile.displayName}
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs ${
                    p.status === "APPROVED"
                      ? "bg-emerald-600/95"
                      : p.status === "REJECTED"
                        ? "bg-red-600/95"
                        : "bg-amber-500/95"
                  }`}
                >
                  {p.status}
                </span>
                {p.isPrimary && (
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-pink-500/95 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                    Main
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-3.5">
                <div>
                  <div className="truncate text-sm font-semibold text-slate-900">
                    {p.profile.displayName}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {p.profile.user.email}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {new Date(p.createdAt).toLocaleString()}
                  </div>
                </div>

                <PhotoActions photoId={p.id} currentStatus={p.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
