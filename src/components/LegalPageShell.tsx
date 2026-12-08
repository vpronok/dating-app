import Link from "next/link"
import { ArrowLeft, Heart } from "lucide-react"

export function LegalPageShell({
  title,
  updated,
  children,
}: {
  title: string
  updated: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-rose-50/60 via-white to-slate-50 text-slate-900">
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-sm">
              <Heart className="h-4.5 w-4.5 fill-current" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">SparkLovo</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-pink-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-10">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-2 text-xs font-medium text-slate-500">Last updated: {updated}</p>
          <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
            {children}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white py-6">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6">
          <span>© 2026 SparkLovo. Adults 18+ only.</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy" className="hover:text-pink-600">Privacy</Link>
            <Link href="/terms" className="hover:text-pink-600">Terms</Link>
            <Link href="/safety" className="hover:text-pink-600">Safety</Link>
            <Link href="/delete-account" className="hover:text-pink-600">Delete Account</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
