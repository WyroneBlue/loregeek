import { getRequestHeader, setResponseHeader, setResponseStatus, type H3Event } from 'h3'

/**
 * CORS for /api/* (the static Android build calls the API cross-origin).
 *
 * - Only allowlisted origins get Access-Control-Allow-Origin, echoed exactly
 *   (never `*` on user routes): the Capacitor WebView origins plus the web
 *   origin from runtime config (NUXT_WEB_ORIGIN, and the origin of
 *   NUXT_PUBLIC_API_BASE when set).
 * - Allowed request headers: Authorization (Supabase bearer) and Content-Type.
 *   No cookies are used, so no Allow-Credentials.
 * - OPTIONS preflights end here: 204 for an allowed origin, 403 otherwise.
 * - /api/poster/* is skipped: that route sends `Access-Control-Allow-Origin: *`
 *   itself (public images; the share card reads the pixels).
 */
export const CAPACITOR_ORIGINS = ['https://localhost', 'capacitor://localhost'] as const

export const CORS_ALLOW_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
export const CORS_ALLOW_HEADERS = 'Authorization, Content-Type'
export const CORS_MAX_AGE_SECONDS = 600

/** Normalises a configured URL to its origin; invalid or non-http(s) values are dropped. */
export function originFrom(value: unknown): string | null {
    if (typeof value !== 'string' || !value.trim()) return null
    try {
        const url = new URL(value.trim())
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null
    }
    catch {
        return null
    }
}

export function corsAllowedOrigins(config: { webOrigin?: unknown, apiBase?: unknown }): ReadonlySet<string> {
    const origins = new Set<string>(CAPACITOR_ORIGINS)
    for (const value of [config.webOrigin, config.apiBase]) {
        const origin = originFrom(value)
        if (origin) origins.add(origin)
    }
    return origins
}

export function corsAppliesTo(path: string): boolean {
    const pathname = path.split('?')[0] ?? ''
    return pathname.startsWith('/api/') && !pathname.startsWith('/api/poster/')
}

/**
 * Adds CORS headers for an allowed Origin. Returns `true` when the request
 * was a preflight and has been answered (the caller ends the request).
 */
export function applyCors(event: H3Event, allowed: ReadonlySet<string>): boolean {
    if (!corsAppliesTo(event.path)) return false
    const origin = getRequestHeader(event, 'origin')
    const isAllowed = typeof origin === 'string' && allowed.has(origin)
    const isPreflight = event.method === 'OPTIONS'

    // Responses differ per Origin, so shared caches must key on it.
    setResponseHeader(event, 'Vary', 'Origin')
    if (isAllowed) {
        setResponseHeader(event, 'Access-Control-Allow-Origin', origin)
    }
    if (!isPreflight) return false

    if (!isAllowed) {
        setResponseStatus(event, 403, 'Forbidden')
        return true
    }
    setResponseHeader(event, 'Access-Control-Allow-Methods', CORS_ALLOW_METHODS)
    setResponseHeader(event, 'Access-Control-Allow-Headers', CORS_ALLOW_HEADERS)
    setResponseHeader(event, 'Access-Control-Max-Age', CORS_MAX_AGE_SECONDS)
    setResponseStatus(event, 204, 'No Content')
    return true
}
