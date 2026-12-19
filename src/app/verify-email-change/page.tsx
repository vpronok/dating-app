"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, Heart, Loader2, Smartphone, XCircle } from "lucide-react"

function VerifyEmailChangeContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get("token")
  const [state, setState] = useState<"loading" | "success" | "error">("loading")
  const [message, setMessage] = useState("Confirming your new email address…")
  const [isAndroidMobile, setIsAndroidMobile] = useState(false)

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsAndroidMobile(/Android/i.test(navigator.userAgent))
    }
  }, [])

  useEffect(() => {
    if (!token) {
      setState("error")
      setMessage("Missing verification token.")
      return
    }
    let cancelled = false
    fetch("/api/auth/verify-email-change", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (res.ok) {
          setState("success")
          setMessage(
            data.message ?? "Your email address has been verified and updated!"
          )
          if (typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent)) {
            window.setTimeout(() => {
              window.location.href = "sparklovo://verified?type=email-change"
            }, 350)
          }
        } else {
          setState("error")
          setMessage(data.error ?? "Could not confirm your new email address.")
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState("error")
          setMessage("Network error while confirming your email change.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-xs">
          <Heart className="h-6 w-6 fill-current" />
        </div>

        {state === "loading" && (
          <div className="space-y-3">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-pink-500" />
            <h1 className="text-lg font-bold text-slate-900">
              Verifying New Email
            </h1>
            <p className="text-sm text-slate-500">{message}</p>
          </div>
        )}

        {state === "success" && (
          <div className="space-y-3">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
            <h1 className="text-xl font-bold text-slate-900">Email Updated!</h1>
            <p className="text-sm text-slate-600">{message}</p>
            <div className="pt-3 flex flex-col gap-2.5">
              {isAndroidMobile && (
                <a
                  href="intent://verified?type=email-change#Intent;scheme=sparklovo;package=com.sparklovo.app;S.browser_fallback_url=https%3A%2F%2Fsparklovo.com%2Fprofile;end"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:from-pink-600 hover:to-rose-600"
                >
                  <Smartphone className="h-4 w-4" />
                  <span>Open SparkLovo App</span>
                </a>
              )}
              <div className="flex justify-center gap-3">
                <Link
                  href="/profile"
                  className="rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:from-pink-600 hover:to-rose-600"
                >
                  Back to Profile
                </Link>
                <Link
                  href="/login"
                  className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Sign In
                </Link>
              </div>
            </div>
          </div>
        )}

        {state === "error" && (
          <div className="space-y-3">
            <XCircle className="mx-auto h-9 w-9 text-rose-500" />
            <h1 className="text-xl font-bold text-slate-900">
              Confirmation Failed
            </h1>
            <p className="text-sm text-slate-600">{message}</p>
            <div className="pt-3">
              <Link
                href="/profile"
                className="inline-block rounded-full bg-pink-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-pink-600"
              >
                Return to Profile
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function VerifyEmailChangePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading…
        </div>
      }
    >
      <VerifyEmailChangeContent />
    </Suspense>
  )
}
