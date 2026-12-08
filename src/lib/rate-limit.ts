/**
 * Lightweight fixed-window rate limiter for single-node Linode deployments
 * (paired with Nginx limit_req_zone at the reverse proxy layer).
 */

interface Bucket {
  count: number
  resetAt: number
}

const globalStore = globalThis as unknown as {
  __sparkRateLimitStore?: Map<string, Bucket>
}

const store =
  globalStore.__sparkRateLimitStore ??
  (globalStore.__sparkRateLimitStore = new Map<string, Bucket>())

let lastPrune = 0

function pruneExpired(now: number) {
  if (now - lastPrune < 60_000) return
  lastPrune = now
  for (const [k, v] of store.entries()) {
    if (v.resetAt <= now) store.delete(k)
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim()
    if (first) return first
  }
  const realIp = req.headers.get("x-real-ip")?.trim()
  if (realIp) return realIp
  return "unknown"
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now()
  pruneExpired(now)

  const current = store.get(key)
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs })
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSec: Math.ceil(windowMs / 1000),
    }
  }

  current.count += 1
  const allowed = current.count <= limit
  return {
    allowed,
    remaining: Math.max(0, limit - current.count),
    retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  }
}
