export const instant = false

import Link from "next/link"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { BadgeCheck, Heart, MapPin, MessageCircle } from "lucide-react"
import { auth } from "@/auth"

export default async function Home() {
  await connection()
  const session = await auth()
  if (session?.user?.id) {
    redirect("/discover")
  }

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-rose-50 via-white to-slate-50 text-slate-900">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-sm">
            <Heart className="h-4.5 w-4.5 fill-current" />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            SparkLovo
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:from-pink-600 hover:to-rose-600"
          >
            Join free
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-14 text-center sm:px-6 sm:py-20">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50 px-3.5 py-1 text-xs font-semibold text-pink-700">
          Real connections · Nearby matches · Instant chat
        </span>

        <h1 className="mt-6 max-w-2xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
          Meet someone{" "}
          <span className="bg-gradient-to-r from-pink-500 to-rose-500 bg-clip-text text-transparent">
            worth talking to.
          </span>
        </h1>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
          Discover people around you who share your vibe, verify your profile for
          trust, and jump straight into real-time chat when you match.
        </p>

        <div className="mt-8 flex w-full max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
          <Link
            href="/signup"
            className="rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-8 py-3.5 text-sm font-semibold text-white shadow-md transition hover:from-pink-600 hover:to-rose-600"
          >
            Create free account
          </Link>
          <Link
            href="/login"
            className="rounded-full border border-slate-300 bg-white px-8 py-3.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
          >
            I already have an account
          </Link>
        </div>

        <div className="mt-16 grid w-full max-w-4xl grid-cols-1 gap-4 text-left sm:grid-cols-3">
          {[
            {
              icon: MapPin,
              title: "Smart local discovery",
              desc: "Filter by age, distance, and who you want to meet.",
            },
            {
              icon: BadgeCheck,
              title: "Verified profiles",
              desc: "Selfie verification and active safety tools keep things real.",
            },
            {
              icon: MessageCircle,
              title: "Instant real-time chat",
              desc: "Share messages, photos, and emojis with live typing and read receipts.",
            },
          ].map((f) => {
            const Icon = f.icon
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  {f.title}
                </h2>
                <p className="mt-1 text-sm text-slate-500">{f.desc}</p>
              </div>
            )
          })}
        </div>
      </main>

      <footer className="border-t border-slate-200/70 bg-white/80 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6">
          <span>© {new Date().getFullYear()} SparkLovo. Adults 18+ only.</span>
          <div className="flex flex-wrap gap-5 font-medium">
            <Link href="/privacy" className="hover:text-pink-600">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-pink-600">
              Terms of Service
            </Link>
            <Link href="/safety" className="hover:text-pink-600">
              Safety Standards
            </Link>
            <Link href="/delete-account" className="hover:text-pink-600">
              Delete Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
