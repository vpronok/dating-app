"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BadgeCheck,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Coins,
  Flag,
  Images,
  LayoutDashboard,
  Menu,
  Users,
} from "lucide-react"

export default function AdminNav({
  pendingPhotos,
  pendingReports,
  pendingVerifications = 0,
  pendingPayments = 0,
}: {
  pendingPhotos: number
  pendingReports: number
  pendingVerifications?: number
  pendingPayments?: number
}) {
  const pathname = usePathname()
  const [expanded, setExpanded] = useState(false)

  const links = [
    {
      href: "/admin",
      label: "Overview",
      icon: LayoutDashboard,
      badge: 0,
      exact: true,
    },
    {
      href: "/admin/photos",
      label: "Photos",
      icon: Images,
      badge: pendingPhotos,
      badgeColor: "bg-amber-100 text-amber-800",
    },
    {
      href: "/admin/verifications",
      label: "Verifications",
      icon: BadgeCheck,
      badge: pendingVerifications,
      badgeColor: "bg-sky-100 text-sky-700",
    },
    {
      href: "/admin/reports",
      label: "Reports",
      icon: Flag,
      badge: pendingReports,
      badgeColor: "bg-red-100 text-red-700",
    },
    { href: "/admin/users", label: "Users", icon: Users, badge: 0 },
    {
      href: "/admin/analytics",
      label: "Revenue & Stats",
      icon: BarChart3,
      badge: 0,
    },
    {
      href: "/admin/monetization",
      label: "Monetization",
      icon: Coins,
      badge: pendingPayments,
      badgeColor: "bg-amber-100 text-amber-800",
    },
  ]

  const currentItem =
    links.find((item) =>
      item.exact ? pathname === item.href : pathname.startsWith(item.href)
    ) ?? links[0]
  const CurrentIcon = currentItem.icon
  const totalAlerts =
    pendingPhotos + pendingReports + pendingVerifications + pendingPayments

  return (
    <>
      {/* Mobile & Tablet (< lg): Expandable Ribbon Menu (no horizontal scroll) */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-left transition hover:border-pink-200 hover:bg-pink-50/30"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-pink-50 text-pink-600">
              <CurrentIcon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Admin Menu
              </span>
              <span className="block truncate text-sm font-bold text-slate-900">
                {currentItem.label}
              </span>
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-2">
            {totalAlerts > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                {totalAlerts}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80">
              <Menu className="h-3.5 w-3.5" />
              <span>{expanded ? "Hide" : "Menu"}</span>
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </span>
        </button>

        {expanded && (
          <nav
            aria-label="Admin mobile navigation"
            className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
          >
            {links.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href)
              const Icon = item.icon

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setExpanded(false)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? "border-pink-200 bg-pink-50 text-pink-700"
                      : "border-slate-200/80 bg-white text-slate-700 hover:border-pink-200 hover:bg-pink-50/40"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {item.badge > 0 && (
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        item.badgeColor ?? "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>
        )}
      </div>

      {/* Desktop (lg+): Vertical Left Sidebar Navigation */}
      <nav
        aria-label="Admin sidebar navigation"
        className="hidden lg:flex lg:flex-col lg:gap-1.5"
      >
        {links.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href)
          const Icon = item.icon

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-pink-50 text-pink-700 ring-1 ring-pink-200/80"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>

              {item.badge > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    item.badgeColor ?? "bg-slate-200 text-slate-700"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          )
        })}
      </nav>
    </>
  )
}
