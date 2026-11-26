import { getRequestIP, setResponseHeader, setResponseStatus, type H3Event } from 'h3'

/**
 * Small in-memory sliding-window rate limiter for the public proxy routes
 * (/api/tmdb/*, /api/poster/*). Per process: on serverless every instance
 * keeps its own window, which is enough to stop one client hammering the TMDB
 * key or the poster proxy. Not a substitute for a shared store.
 */
export interface RateLimitResult {
    allowed: boolean
    /** Requests left in the current window (0 when blocked). */
    remaining: number
    /** Seconds until the next request is allowed (0 when allowed). */
    retryAfterSeconds: number
}

export interface RateLimiterOptions {
    limit: number
    windowMs: number
    /** Sweep expired keys once the map holds this many (bounds memory). */
    maxKeys?: number
}

export class SlidingWindowRateLimiter {
    readonly limit: number
    readonly windowMs: number
    private readonly maxKeys: number
    private readonly hits = new Map<string, number[]>()

    constructor({ limit, windowMs, maxKeys = 10_000 }: RateLimiterOptions) {
        if (limit < 1 || windowMs < 1) throw new Error('rate limit and window must be positive')
        this.limit = limit
        this.windowMs = windowMs
        this.maxKeys = maxKeys
    }

    /** Records one request for `key` at `now` (ms) unless it is over the limit. */
    hit(key: string, now: number = Date.now()): RateLimitResult {
        const windowStart = now - this.windowMs
        const stamps = (this.hits.get(key) ?? []).filter(t => t > windowStart)

        if (stamps.length >= this.limit) {
            this.hits.set(key, stamps)
            const oldest = stamps[0]!
            return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000)) }
        }

        stamps.push(now)
        this.hits.set(key, stamps)
        if (this.hits.size > this.maxKeys) this.sweep(now)
        return { allowed: true, remaining: this.limit - stamps.length, retryAfterSeconds: 0 }
    }

    /** Drops keys whose newest request is outside the window. */
    sweep(now: number = Date.now()) {
        const windowStart = now - this.windowMs
        for (const [key, stamps] of this.hits) {
            if (!stamps.length || stamps[stamps.length - 1]! <= windowStart) this.hits.delete(key)
        }
    }

    get size() {
        return this.hits.size
    }
}

/**
 * Per-IP limits per minute. TMDB metadata: 60. Posters get a wider window:
 * the 3D timeline (UniverseScene.vue) loads every poster texture through the
 * proxy at once (~70-100 requests), which a 60/min limit would cut off.
 */
export const PROXY_LIMITS = {
    tmdb: { limit: 60, windowMs: 60_000 },
    poster: { limit: 300, windowMs: 60_000 },
} as const

export type ProxyBucket = keyof typeof PROXY_LIMITS

const limiters = new Map<ProxyBucket, SlidingWindowRateLimiter>()

function limiterFor(bucket: ProxyBucket) {
    let limiter = limiters.get(bucket)
    if (!limiter) {
        limiter = new SlidingWindowRateLimiter(PROXY_LIMITS[bucket])
        limiters.set(bucket, limiter)
    }
    return limiter
}

/**
 * Which bucket a request falls in: the public GET proxies only. The admin-only
 * POST /api/tmdb/enrich is not rate limited (it requires an admin token).
 */
export function proxyBucketFor(path: string, method: string): ProxyBucket | null {
    if (method !== 'GET' && method !== 'HEAD') return null
    const pathname = path.split('?')[0] ?? ''
    if (pathname.startsWith('/api/poster/')) return 'poster'
    if (pathname.startsWith('/api/tmdb/')) return 'tmdb'
    return null
}

/**
 * Counts the request against the client IP's window. When it is over the
 * limit, sets 429 + Retry-After and returns the JSON body to send (the caller
 * returns it, which ends the request); otherwise returns null.
 */
export function enforceRateLimit(event: H3Event, bucket: ProxyBucket) {
    const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
    const result = limiterFor(bucket).hit(ip)
    if (result.allowed) return null
    setResponseStatus(event, 429, 'Too Many Requests')
    setResponseHeader(event, 'Retry-After', result.retryAfterSeconds)
    return { statusCode: 429, message: 'Too many requests', retryAfter: result.retryAfterSeconds }
}
