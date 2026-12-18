"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BadgeCheck,
  BarChart3,
  Coins,
  Flag,
  Images,
  LayoutDashboard,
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

  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-1.5">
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
  )
}
