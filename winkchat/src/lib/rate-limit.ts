/**
 * Tiny in-memory rate limiter (sliding window per key).
 * Protects auth/upload endpoints from brute-force & spam so the server
 * never gets overloaded. Zero external dependencies, zero cost.
 */

const buckets = new Map<string, { count: number; resetAt: number }>()

const MAX_KEYS = 10_000

function prune(now: number) {
  if (buckets.size < MAX_KEYS) return
  for (const [k, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(k)
  }
}

export type RateLimitResult = { ok: boolean; retryAfter: number }

/** Returns ok=false when the key exceeded `limit` requests inside `windowMs`. */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  prune(now)
  const b = buckets.get(key)
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true, retryAfter: 0 }
  }
  b.count += 1
  if (b.count > limit) {
    return { ok: false, retryAfter: Math.ceil((b.resetAt - now) / 1000) }
  }
  return { ok: true, retryAfter: 0 }
}

/** Client IP best-effort (behind the gateway/proxy). */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return req.headers.get('x-real-ip') ?? 'local'
}

/** 429 response with a friendly Vietnamese message. */
export function tooManyRequests(retryAfter: number): Response {
  return Response.json(
    { error: `Thao tác quá nhanh. Vui lòng thử lại sau ${retryAfter} giây.` },
    { status: 429, headers: { 'retry-after': String(retryAfter) } },
  )
}
