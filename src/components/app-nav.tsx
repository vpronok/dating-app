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
  { href: "/discover", label: "Find your Match", shortLabel: "Match", icon: Compass },
  { href: "/matches", label: "Matches", shortLabel: "Matches", icon: MessageCircle },
  { href: "/wallet", label: "Credit", shortLabel: "Credit", icon: Coins },
  { href: "/profile", label: "Profile", shortLabel: "Profile", icon: User },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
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

  const desktopItems = onboarding
    ? isAdmin
      ? [{ href: "/admin", label: "Admin", shortLabel: "Admin", icon: Shield }]
      : []
    : isAdmin
      ? [...NAV_ITEMS, { href: "/admin", label: "Admin", shortLabel: "Admin", icon: Shield }]
      : NAV_ITEMS

  const isChatRoom = pathname.startsWith("/chat/")
  const showMobileBottomBar = !onboarding && !isChatRoom

  async function handleSignOut() {
    disconnectSocket()
    await signOut({ callbackUrl: "/login" })
  }

  return (
    <>
      {/* Top Bar (Desktop full nav + Mobile sleek app header) */}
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
            <span>SparkLovo</span>
          </Link>

          {/* Desktop Navigation Pills */}
          <div className="hidden items-center gap-1 md:flex">
            {desktopItems.map((item) => {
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
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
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

          {/* Right Action Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-1.5 text-xs font-semibold text-pink-700 transition hover:bg-pink-100 md:hidden"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Admin</span>
              </Link>
            )}
            <ThemeToggle />
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile App-Style Fixed Bottom Navigation Bar */}
      {showMobileBottomBar && (
        <nav
          aria-label="Primary mobile navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1.5">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href === "/matches" && pathname.startsWith("/chat"))
              const showBadge = item.href === "/matches" && unreadTotal > 0
              const Icon = item.icon

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition ${
                    active ? "text-pink-600" : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`relative flex h-8 w-12 items-center justify-center rounded-full transition ${
                      active ? "bg-pink-50" : ""
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {showBadge && (
                      <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-4.5 items-center justify-center rounded-full bg-pink-500 px-1 py-0.5 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                        {unreadTotal > 99 ? "99+" : unreadTotal}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] leading-tight ${
                      active ? "font-bold" : "font-medium"
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                </Link>
              )
            })}
          </div>
        </nav>
      )}
    </>
  )
}
