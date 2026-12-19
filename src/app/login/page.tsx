"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { Eye, EyeOff, Heart, Mail, Phone } from "lucide-react"

export default function LoginPage() {
  const router = useRouter()
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("email")
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [needsVerification, setNeedsVerification] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendNote, setResendNote] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setNeedsVerification(false)
    setResendNote("")
    setLoading(true)

    const result = await signIn("credentials", {
      email: identifier.trim(),
      password,
      redirect: false,
    })

    setLoading(false)

    if (result?.error) {
      if (result.code === "EMAIL_NOT_VERIFIED") {
        setNeedsVerification(true)
        setError(
          "Please verify your email address before logging in. Check your inbox for the SparkLovo confirmation link."
        )
      } else {
        setError(
          loginMethod === "phone"
            ? "Invalid phone number or password. Make sure you've saved your phone number in your profile."
            : "Invalid email or password"
        )
      }
      return
    }

    router.push("/discover")
    router.refresh()
  }

  async function handleResendVerification() {
    const trimmed = identifier.trim().toLowerCase()
    if (!trimmed || !trimmed.includes("@") || resending) return
    setResending(true)
    setResendNote("")
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      })
      if (res.ok) {
        setResendNote("Fresh confirmation link sent! Check your inbox and spam folder.")
      } else {
        const data = await res.json().catch(() => ({}))
        setResendNote(data.error ?? "Please wait a moment before trying again.")
      }
    } catch {
      setResendNote("Network error. Please try again.")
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
            Welcome back
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in with your email or phone number
          </p>
        </div>

        {/* Email / Phone Switcher */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setLoginMethod("email")
              setIdentifier("")
              setError("")
              setNeedsVerification(false)
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              loginMethod === "email"
                ? "bg-white text-pink-600 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Email</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMethod("phone")
              setIdentifier("")
              setError("")
              setNeedsVerification(false)
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              loginMethod === "phone"
                ? "bg-white text-pink-600 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Phone className="h-3.5 w-3.5" />
            <span>Phone Number</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                needsVerification
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              <p>{error}</p>
              {needsVerification && identifier.includes("@") && (
                <div className="mt-2.5 space-y-2">
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={resending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {resending ? "Sending…" : "Resend verification email"}
                  </button>
                  {resendNote && (
                    <p className="text-xs font-medium text-emerald-700">
                      {resendNote}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="identifier"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {loginMethod === "phone" ? "Phone number" : "Email"}
            </label>
            <input
              id="identifier"
              type={loginMethod === "phone" ? "tel" : "email"}
              autoComplete={loginMethod === "phone" ? "tel" : "email"}
              placeholder={
                loginMethod === "phone"
                  ? "e.g. +254712345678 or 0712345678"
                  : "you@example.com"
              }
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-pink-600 hover:text-pink-700"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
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
            {loading ? "Signing in…" : "Log in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to SparkLovo?{" "}
          <Link
            href="/signup"
            className="font-semibold text-pink-600 hover:text-pink-700"
          >
            Create an account
          </Link>
        </p>
      </div>
    </main>
  )
}
