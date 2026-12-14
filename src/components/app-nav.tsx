"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut } from "next-auth/react"
import {
  Coins,
  Compass,
  Heart,
  LogOut,
  MessageCircle,
  Settings,
  Shield,
  User,
} from "lucide-react"
import { disconnectSocket } from "@/lib/socket"
import { useSocket } from "@/components/socket-provider"
import { ThemeToggle } from "@/components/theme-provider"

const NAV_ITEMS = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/matches", label: "Matches", icon: MessageCircle },
  { href: "/wallet", label: "Credit", icon: Coins },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
]

export default function AppNav({
  isAdmin = false,
  onboarding = false,
  className = "",
}: {
  isAdmin?: boolean
  onboarding?: boolean
  className?: string
}) {
  const pathname = usePathname()
  const { unreadTotal } = useSocket()

  const items = onboarding
    ? isAdmin
      ? [{ href: "/admin", label: "Admin", icon: Shield }]
      : []
    : isAdmin
      ? [...NAV_ITEMS, { href: "/admin", label: "Admin", icon: Shield }]
      : NAV_ITEMS

  async function handleSignOut() {
    disconnectSocket()
    await signOut({ callbackUrl: "/login" })
  }

  return (
    <nav
      className={`sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md ${className}`}
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
        <Link
          href={onboarding ? "/profile" : "/discover"}
          className="flex shrink-0 items-center gap-2 text-base font-bold tracking-tight text-slate-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-xs">
            <Heart className="h-4 w-4 fill-current" />
          </span>
          <span className="hidden sm:inline">SparkLovo</span>
        </Link>

        <div className="flex items-center gap-1 overflow-x-auto">
          {items.map((item) => {
            const active =
              pathname === item.href ||
              (item.href === "/matches" && pathname.startsWith("/chat")) ||
              (item.href === "/admin" && pathname.startsWith("/admin"))

            const showBadge = item.href === "/matches" && unreadTotal > 0

            const Icon = item.icon

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition sm:px-3.5 ${
                  active
                    ? "bg-pink-50 text-pink-600"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {showBadge && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-pink-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {unreadTotal > 99 ? "99+" : unreadTotal}
                  </span>
                )}
              </Link>
            )
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeToggle />
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </nav>
  )
}
