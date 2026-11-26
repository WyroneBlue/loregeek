import { isIP } from 'node:net'
import { getRequestHeader, setResponseHeader, setResponseStatus, type H3Event } from 'h3'

/**
 * Small in-memory sliding-window rate limiter for the public proxy routes
 * (/api/tmdb/*, /api/poster/*).
 *
 * Windows are PER SERVER INSTANCE: on serverless (Vercel) every instance keeps
 * its own map, so the effective limit is `limit x instances`, and a cold start
 * begins empty. That is enough to stop one client hammering the TMDB key or
 * the poster proxy from one instance; it is not a substitute for a shared
 * store (Redis/KV) if a hard global limit is ever needed.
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
    /** Hard cap on tracked keys; the least recently seen keys are evicted first. */
    maxKeys?: number
    /** Minimum time between two sweeps of expired keys (default: windowMs). */
    sweepIntervalMs?: number
}

export class SlidingWindowRateLimiter {
    readonly limit: number
    readonly windowMs: number
    private readonly maxKeys: number
    private readonly sweepIntervalMs: number
    private lastSweep = Number.NEGATIVE_INFINITY
    /** Insertion order = last-seen order (a hit re-inserts its key at the end). */
    private readonly hits = new Map<string, number[]>()

    constructor({ limit, windowMs, maxKeys = 10_000, sweepIntervalMs }: RateLimiterOptions) {
        if (limit < 1 || windowMs < 1) throw new Error('rate limit and window must be positive')
        if (maxKeys < 1) throw new Error('maxKeys must be positive')
        this.limit = limit
        this.windowMs = windowMs
        this.maxKeys = maxKeys
        this.sweepIntervalMs = sweepIntervalMs ?? windowMs
    }

    /** Records one request for `key` at `now` (ms) unless it is over the limit. */
    hit(key: string, now: number = Date.now()): RateLimitResult {
        if (now - this.lastSweep >= this.sweepIntervalMs) this.sweep(now)

        const windowStart = now - this.windowMs
        const stamps = (this.hits.get(key) ?? []).filter(t => t > windowStart)
        // Move the key to the end: the map's front holds the least recently seen keys.
        this.hits.delete(key)

        if (stamps.length >= this.limit) {
            this.hits.set(key, stamps)
            const oldest = stamps[0]!
            return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000)) }
        }

        stamps.push(now)
        this.hits.set(key, stamps)
        this.evictOverflow()
        return { allowed: true, remaining: this.limit - stamps.length, retryAfterSeconds: 0 }
    }

    /** Drops keys whose newest request is outside the window. */
    sweep(now: number = Date.now()) {
        this.lastSweep = now
        const windowStart = now - this.windowMs
        for (const [key, stamps] of this.hits) {
            if (!stamps.length || stamps[stamps.length - 1]! <= windowStart) this.hits.delete(key)
        }
    }

    /** Bounds memory: evicts the least recently seen keys beyond maxKeys (O(1) each). */
    private evictOverflow() {
        while (this.hits.size > this.maxKeys) {
            const oldest = this.hits.keys().next().value
            if (oldest === undefined) break
            this.hits.delete(oldest)
        }
    }

    get size() {
        return this.hits.size
    }
}

function firstValidIp(value: string | undefined): string | null {
    if (!value) return null
    const candidate = value.split(',')[0]?.trim() ?? ''
    return isIP(candidate) ? candidate : null
}

/**
 * Client IP for rate limiting. Never the leftmost X-Forwarded-For entry: a
 * client can put anything there. Order:
 * 1. x-vercel-forwarded-for (set by Vercel's edge, overwrites client values);
 * 2. x-real-ip (set by Vercel and by a typical reverse proxy);
 * 3. the socket address (direct connections, local runs).
 */
export function clientIp(event: H3Event): string {
    return firstValidIp(getRequestHeader(event, 'x-vercel-forwarded-for'))
        ?? firstValidIp(getRequestHeader(event, 'x-real-ip'))
        ?? event.node.req.socket?.remoteAddress
        ?? 'unknown'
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
    const result = limiterFor(bucket).hit(clientIp(event))
    if (result.allowed) return null
    setResponseStatus(event, 429, 'Too Many Requests')
    setResponseHeader(event, 'Retry-After', result.retryAfterSeconds)
    return { statusCode: 429, message: 'Too many requests', retryAfter: result.retryAfterSeconds }
}
