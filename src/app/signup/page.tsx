"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckCircle2, Eye, EyeOff, Heart, Mail } from "lucide-react"

export default function SignupPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [resendNote, setResendNote] = useState("")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)

    const trimmedEmail = email.trim().toLowerCase()
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "Registration failed")
        return
      }

      setRegisteredEmail(trimmedEmail)
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  async function handleResend() {
    if (!registeredEmail || resending) return
    setResending(true)
    setResendNote("")
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: registeredEmail }),
      })
      if (res.ok) {
        setResendNote("Verification email resent! Please check your inbox and spam folder.")
      } else {
        const data = await res.json().catch(() => ({}))
        setResendNote(data.error ?? "Please wait a moment before resending.")
      }
    } catch {
      setResendNote("Network error while resending.")
    } finally {
      setResending(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-rose-50 via-white to-slate-50 p-4 text-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <Link
            href="/"
            className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-sm"
          >
            <Heart className="h-6 w-6 fill-current" />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {registeredEmail ? "Confirm your email" : "Create your account"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {registeredEmail
              ? "One quick step before you join SparkLovo"
              : "Start meeting people near you on SparkLovo"}
          </p>
        </div>

        {registeredEmail ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-semibold text-slate-900">
                Welcome to SparkLovo! Check your inbox.
              </p>
              <p className="text-sm leading-relaxed text-slate-600">
                We sent a confirmation link to{" "}
                <span className="font-semibold text-slate-900">{registeredEmail}</span>.
                Click the link in that email within 24 hours to activate your account and log in.
              </p>
              <p className="text-xs text-slate-400">
                Didn&apos;t see it? Check your Spam or Promotions folder.
              </p>
            </div>

            {resendNote && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                {resendNote}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <Mail className="h-4 w-4" />
                {resending ? "Resending…" : "Resend confirmation email"}
              </button>

              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600"
              >
                Go to Log in
              </Link>
            </div>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-16 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
              >
                {loading ? "Creating account…" : "Create account"}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-pink-600 hover:text-pink-700"
              >
                Log in
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  )
}
