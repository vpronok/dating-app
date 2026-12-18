"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Pause, Play, RefreshCw } from "lucide-react"

export default function AdminLiveRefresh({
  intervalMs = 10_000,
}: {
  intervalMs?: number
}) {
  const router = useRouter()
  const [enabled, setEnabled] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<string>("")

  const triggerRefresh = useCallback(
    (force = false) => {
      if (typeof document === "undefined") return
      if (!force) {
        if (document.visibilityState !== "visible") return
        const activeTag = document.activeElement?.tagName
        if (
          activeTag === "INPUT" ||
          activeTag === "TEXTAREA" ||
          activeTag === "SELECT"
        ) {
          return
        }
      }
      setRefreshing(true)
      router.refresh()
      setLastUpdated(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      )
      setTimeout(() => setRefreshing(false), 500)
    },
    [router]
  )

  useEffect(() => {
    setLastUpdated(
      new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    )
  }, [])

  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(() => {
      triggerRefresh(false)
    }, intervalMs)

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        triggerRefresh(false)
      }
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [enabled, intervalMs, triggerRefresh])

  return (
    <div className="mb-3 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
          <span
            className={`h-2 w-2 rounded-full ${
              enabled ? "animate-pulse bg-emerald-500" : "bg-slate-400"
            }`}
          />
          <span>{enabled ? "Live Auto-Sync" : "Auto-Sync Paused"}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={enabled ? "Pause auto-refresh" : "Resume auto-refresh"}
            onClick={() => setEnabled((v) => !v)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
          >
            {enabled ? (
              <Pause className="h-3 w-3" />
            ) : (
              <Play className="h-3 w-3" />
            )}
          </button>
          <button
            type="button"
            title="Refresh data now"
            onClick={() => triggerRefresh(true)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>
      {lastUpdated && (
        <div className="mt-0.5 text-[10px] text-slate-400">
          Updated {lastUpdated} · every {Math.round(intervalMs / 1000)}s
        </div>
      )}
    </div>
  )
}
