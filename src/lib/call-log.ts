export type CallLogPayload = {
  mode: "AUDIO" | "VIDEO"
  outcome: "COMPLETED" | "MISSED" | "DECLINED" | "CANCELLED"
  durationSeconds: number
}

export function parseCallLog(content: string | null | undefined): CallLogPayload | null {
  if (!content) return null
  try {
    const parsed = JSON.parse(content) as Partial<CallLogPayload>
    const mode = parsed.mode === "AUDIO" ? "AUDIO" : "VIDEO"
    const rawOutcome = parsed.outcome
    const outcome: CallLogPayload["outcome"] =
      rawOutcome === "COMPLETED" ||
      rawOutcome === "MISSED" ||
      rawOutcome === "DECLINED" ||
      rawOutcome === "CANCELLED"
        ? rawOutcome
        : (parsed.durationSeconds ?? 0) > 0
          ? "COMPLETED"
          : "MISSED"
    const durationSeconds =
      typeof parsed.durationSeconds === "number" && Number.isFinite(parsed.durationSeconds)
        ? Math.max(0, Math.round(parsed.durationSeconds))
        : 0
    return { mode, outcome, durationSeconds }
  } catch {
    return null
  }
}

export function formatCallDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s}s`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  if (h > 0) return `${h}h ${m}m`
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`
}

export function formatCallSummary(
  content: string | null | undefined,
  viewerIsCaller?: boolean
): {
  title: string
  subtitle: string
  isMissed: boolean
  mode: "AUDIO" | "VIDEO"
} {
  const log = parseCallLog(content)
  if (!log) {
    return {
      title: "Call",
      subtitle: "",
      isMissed: false,
      mode: "AUDIO",
    }
  }
  const kind = log.mode === "VIDEO" ? "video call" : "voice call"
  const KindCap = log.mode === "VIDEO" ? "Video call" : "Voice call"

  if (log.outcome === "COMPLETED") {
    const dir =
      viewerIsCaller === undefined
        ? KindCap
        : viewerIsCaller
          ? `Outgoing ${kind}`
          : `Incoming ${kind}`
    return {
      title: dir,
      subtitle:
        log.durationSeconds > 0 ? formatCallDuration(log.durationSeconds) : "Connected",
      isMissed: false,
      mode: log.mode,
    }
  }

  if (log.outcome === "DECLINED") {
    return {
      title: `Declined ${kind}`,
      subtitle: viewerIsCaller ? "Not answered" : "You declined",
      isMissed: true,
      mode: log.mode,
    }
  }

  if (log.outcome === "CANCELLED") {
    return {
      title: viewerIsCaller === false ? `Missed ${kind}` : `Cancelled ${kind}`,
      subtitle: viewerIsCaller === false ? "Tap to call back" : "Cancelled before answer",
      isMissed: viewerIsCaller === false,
      mode: log.mode,
    }
  }

  // MISSED / NO_ANSWER
  return {
    title: viewerIsCaller === true ? `Unanswered ${kind}` : `Missed ${kind}`,
    subtitle: viewerIsCaller === true ? "No answer" : "Tap to call back",
    isMissed: true,
    mode: log.mode,
  }
}

export function formatCallPreview(
  content: string | null | undefined,
  viewerIsCaller?: boolean
): string {
  const summary = formatCallSummary(content, viewerIsCaller)
  return summary.subtitle && summary.title.includes("call") && !summary.isMissed
    ? `${summary.title} · ${summary.subtitle}`
    : summary.title
}
