/**
 * Security headers for the web deploy (phase 15).
 *
 * - BASE_SECURITY_HEADERS go on every response (nuxt.config.ts routeRules, so
 *   the Vercel CDN sends them for static files too).
 * - The Content-Security-Policy goes on HTML documents only
 *   (server/plugins/security-headers.ts). It is built per response: the
 *   Supabase origin comes from runtime config and every inline script Nuxt
 *   renders (import map, `window.__NUXT__` config) is allowed by its sha256
 *   hash, so neither 'unsafe-inline' nor 'unsafe-eval' is needed for scripts.
 *
 * The Capacitor build is a static `nuxt generate` export: none of this applies
 * there (the WebView serves files without these headers).
 */

export const BASE_SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
} as const

/** Hosts the app legitimately talks to besides its own origin. */
export const TMDB_IMAGE_ORIGIN = 'https://image.tmdb.org'
export const YOUTUBE_EMBED_ORIGIN = 'https://www.youtube-nocookie.com'

export interface CspOptions {
    /** runtimeConfig.public.supabase.url */
    supabaseUrl?: string | null
    /** runtimeConfig.public.apiBase (empty on the web deploy) */
    apiBase?: string | null
    /** base64 sha256 hashes of the document's inline scripts */
    scriptHashes?: readonly string[]
}

/** `https://x.supabase.co/` -> `https://x.supabase.co`; invalid or empty -> null. */
export function originOf(url: string | null | undefined): string | null {
    if (!url) return null
    try {
        const parsed = new URL(url)
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
        return parsed.origin
    }
    catch {
        return null
    }
}

/** Supabase realtime uses a websocket on the same host. */
function websocketOrigin(origin: string): string {
    return origin.replace(/^http/, 'ws')
}

export function buildContentSecurityPolicy(options: CspOptions = {}): string {
    const supabase = originOf(options.supabaseUrl)
    const apiBase = originOf(options.apiBase)
    const hashes = (options.scriptHashes ?? []).map(hash => `'sha256-${hash}'`)

    // blob: lets three's GLTFLoader fetch the textures embedded in a .glb (it
    // wraps them in blob URLs and decodes them with fetch + createImageBitmap);
    // only this page's own scripts can create blob URLs.
    const connect = ["'self'", 'blob:']
    if (supabase) connect.push(supabase, websocketOrigin(supabase))
    if (apiBase && apiBase !== supabase) connect.push(apiBase)

    const directives: Record<string, string[]> = {
        'default-src': ["'self'"],
        'script-src': ["'self'", ...hashes],
        // Vue and the Tres canvas set inline style attributes; styles cannot run code.
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', TMDB_IMAGE_ORIGIN],
        'font-src': ["'self'"],
        'connect-src': connect,
        'frame-src': [YOUTUBE_EMBED_ORIGIN],
        'worker-src': ["'self'"],
        'manifest-src': ["'self'"],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
    }
    return Object.entries(directives)
        .map(([name, values]) => `${name} ${values.join(' ')}`)
        .join('; ')
}

const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi
/** Script types the browser does not execute (data blocks), so CSP ignores them. */
const DATA_SCRIPT_TYPE = /\btype\s*=\s*["']?(?:application\/(?:ld\+)?json)\b/i

/**
 * Bodies of the inline scripts in an HTML document that CSP governs:
 * classic and module scripts and import maps, without a `src`. JSON data
 * blocks (`__NUXT_DATA__`) are not executed and need no hash.
 */
export function inlineScriptBodies(html: string): string[] {
    const bodies: string[] = []
    for (const match of html.matchAll(INLINE_SCRIPT)) {
        const attrs = match[1] ?? ''
        const body = match[2] ?? ''
        if (/\bsrc\s*=/i.test(attrs) || DATA_SCRIPT_TYPE.test(attrs) || !body) continue
        bodies.push(body)
    }
    return bodies
}
