"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { AlertCircle, CheckCircle2, Heart, Loader2, Mail } from "lucide-react"

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const email = searchParams.get("email") ?? ""
  const token = searchParams.get("token") ?? ""

  const [status, setStatus] = useState<"loading" | "success" | "error">(
    email && token ? "loading" : "error"
  )
  const [message, setMessage] = useState(
    email && token
      ? "Confirming your email address…"
      : "This verification link is incomplete or invalid."
  )
  const [resending, setResending] = useState(false)
  const [resentMsg, setResentMsg] = useState("")

  useEffect(() => {
    if (!email || !token) return
    let cancelled = false

    async function verify() {
      try {
        const res = await fetch("/api/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, token }),
        })
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (res.ok && data.ok) {
          setStatus("success")
          setMessage(
            data.alreadyVerified
              ? "Your email is already confirmed. You can log in to SparkLovo anytime."
              : "Your email is confirmed! Welcome to SparkLovo — log in to complete your profile and start matching."
          )
        } else {
          setStatus("error")
          setMessage(
            data.error ||
              "This verification link is invalid or has expired. Request a new link below."
          )
        }
      } catch {
        if (!cancelled) {
          setStatus("error")
          setMessage("Network error while verifying your email. Please try again.")
        }
      }
    }

    verify()
    return () => {
      cancelled = true
    }
  }, [email, token])

  async function handleResend() {
    if (!email || resending) return
    setResending(true)
    setResentMsg("")
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
      if (res.ok) {
        setResentMsg("A fresh verification email has been sent. Please check your inbox.")
      } else {
        const data = await res.json().catch(() => ({}))
        setResentMsg(data.error || "Could not resend email right now.")
      }
    } catch {
      setResentMsg("Network error. Please try again.")
    } finally {
      setResending(false)
    }
  }

  if (status === "loading") {
    return (
      <div className="space-y-4 py-4 text-center">
        <Loader2 className="mx-auto h-10 w-10 animate-spin text-pink-500" />
        <p className="text-sm font-medium text-slate-600">{message}</p>
      </div>
    )
  }

  if (status === "success") {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900">Email verified!</h2>
          <p className="text-sm text-slate-600">{message}</p>
        </div>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600"
        >
          Log in to SparkLovo
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
        <AlertCircle className="h-6 w-6" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-lg font-bold text-slate-900">Verification failed</h2>
        <p className="text-sm text-slate-600">{message}</p>
      </div>

      {resentMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          {resentMsg}
        </div>
      )}

      {email && (
        <button
          type="button"
          onClick={handleResend}
          disabled={resending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
        >
          <Mail className="h-4 w-4" />
          {resending ? "Sending new link…" : "Resend verification email"}
        </button>
      )}

      <Link
        href="/login"
        className="inline-block text-sm font-semibold text-pink-600 hover:text-pink-700"
      >
        Back to Log in
      </Link>
    </div>
  )
}

export default function VerifyEmailPage() {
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
            SparkLovo
          </h1>
        </div>

        <Suspense
          fallback={
            <p className="text-center text-sm text-slate-500">
              Checking verification link…
            </p>
          }
        >
          <VerifyEmailContent />
        </Suspense>
      </div>
    </main>
  )
}
