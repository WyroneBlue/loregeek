import { enforceRateLimit, proxyBucketFor } from '../utils/rateLimit'

/**
 * Per-IP rate limit on the public proxy routes (/api/tmdb/*, /api/poster/*).
 * Runs as middleware so it also covers cached handlers, whose body is skipped
 * on a cache hit.
 */
export default defineEventHandler((event) => {
    const bucket = proxyBucketFor(event.path, event.method)
    if (!bucket) return
    const blocked = enforceRateLimit(event, bucket)
    // Returning a body ends the request with 429 + Retry-After.
    if (blocked) return blocked
})
