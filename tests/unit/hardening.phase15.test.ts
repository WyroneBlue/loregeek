import { readFileSync } from 'node:fs'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { createEvent } from 'h3'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { emptyFilterTitle } from '../../app/utils/timelineLabels'
import { posterRowPositions, shareLayout, shareTextAnchor } from '../../shared/share'
import { PROXY_LIMITS, SlidingWindowRateLimiter, enforceRateLimit, proxyBucketFor } from '../../server/utils/rateLimit'
import { BASE_SECURITY_HEADERS, buildContentSecurityPolicy, inlineScriptBodies, originOf } from '../../shared/securityHeaders'

describe('SlidingWindowRateLimiter', () => {
    it('allows up to the limit inside one window, then blocks with Retry-After', () => {
        const limiter = new SlidingWindowRateLimiter({ limit: 60, windowMs: 60_000 })
        const t0 = 1_000_000
        for (let i = 0; i < 60; i++) {
            expect(limiter.hit('1.2.3.4', t0 + i * 100).allowed).toBe(true)
        }
        const blocked = limiter.hit('1.2.3.4', t0 + 6_000)
        expect(blocked).toEqual({ allowed: false, remaining: 0, retryAfterSeconds: 54 })
    })

    it('slides: a request is allowed again once the oldest hit leaves the window', () => {
        const limiter = new SlidingWindowRateLimiter({ limit: 2, windowMs: 1_000 })
        expect(limiter.hit('a', 0).allowed).toBe(true)
        expect(limiter.hit('a', 500).allowed).toBe(true)
        expect(limiter.hit('a', 999).allowed).toBe(false)
        // The hit at t=0 expires after t=1000; the one at 500 is still counted.
        const after = limiter.hit('a', 1_001)
        expect(after.allowed).toBe(true)
        expect(after.remaining).toBe(0)
        expect(limiter.hit('a', 1_200).allowed).toBe(false)
    })

    it('blocked requests do not extend the window', () => {
        const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1_000 })
        limiter.hit('a', 0)
        for (let t = 100; t < 1_000; t += 100) expect(limiter.hit('a', t).allowed).toBe(false)
        expect(limiter.hit('a', 1_001).allowed).toBe(true)
    })

    it('keeps a separate window per key, caps the map at maxKeys and sweeps stale keys', () => {
        const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1_000, maxKeys: 2 })
        expect(limiter.hit('a', 0).allowed).toBe(true)
        expect(limiter.hit('b', 0).allowed).toBe(true)
        expect(limiter.hit('a', 10).allowed).toBe(false)
        // A third key over maxKeys evicts the least recently seen key (b; a was just seen).
        limiter.hit('c', 500)
        expect(limiter.size).toBe(2)
        expect(limiter.hit('a', 600).allowed).toBe(false)
        expect(limiter.hit('b', 600).allowed).toBe(true)
        // After a window the throttled sweep drops the stale keys.
        limiter.hit('d', 5_000)
        expect(limiter.size).toBe(1)
    })

    it('rejects a non-positive configuration', () => {
        expect(() => new SlidingWindowRateLimiter({ limit: 0, windowMs: 1_000 })).toThrow()
    })
})

describe('enforceRateLimit', () => {
    function requestFrom(ip: string) {
        const req = new IncomingMessage(new Socket())
        req.method = 'GET'
        req.url = '/api/tmdb/1'
        req.headers['x-vercel-forwarded-for'] = ip
        const res = new ServerResponse(req)
        return { event: createEvent(req, res), res }
    }

    it('answers the 61st TMDB request in a minute with 429 and Retry-After', () => {
        for (let i = 0; i < PROXY_LIMITS.tmdb.limit; i++) {
            expect(enforceRateLimit(requestFrom('203.0.113.7').event, 'tmdb')).toBeNull()
        }
        const { event, res } = requestFrom('203.0.113.7')
        const body = enforceRateLimit(event, 'tmdb')
        expect(body?.statusCode).toBe(429)
        expect(res.statusCode).toBe(429)
        expect(Number(res.getHeader('retry-after'))).toBeGreaterThanOrEqual(1)
        // Another client is not affected.
        expect(enforceRateLimit(requestFrom('203.0.113.8').event, 'tmdb')).toBeNull()
    })
})

describe('proxyBucketFor', () => {
    it('limits the public GET proxies only', () => {
        expect(proxyBucketFor('/api/tmdb/299534?type=movie', 'GET')).toBe('tmdb')
        expect(proxyBucketFor('/api/tmdb/1/credits', 'GET')).toBe('tmdb')
        expect(proxyBucketFor('/api/poster/w500/abc.jpg', 'GET')).toBe('poster')
        expect(proxyBucketFor('/api/tmdb/enrich', 'POST')).toBeNull()
        expect(proxyBucketFor('/api/reviews?slug=x', 'GET')).toBeNull()
        expect(proxyBucketFor('/timeline', 'GET')).toBeNull()
    })

    it('uses 60/min for TMDB metadata', () => {
        expect(PROXY_LIMITS.tmdb).toEqual({ limit: 60, windowMs: 60_000 })
        expect(PROXY_LIMITS.poster.limit).toBeGreaterThanOrEqual(PROXY_LIMITS.tmdb.limit)
    })
})

describe('security headers', () => {
    it('base headers deny framing and sniffing', () => {
        expect(BASE_SECURITY_HEADERS['X-Frame-Options']).toBe('DENY')
        expect(BASE_SECURITY_HEADERS['X-Content-Type-Options']).toBe('nosniff')
        expect(BASE_SECURITY_HEADERS['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
        expect(BASE_SECURITY_HEADERS['Permissions-Policy']).toContain('camera=()')
    })

    it('CSP allows self, Supabase (https + wss), blob: fetches (GLB textures), TMDB images and the YouTube embed only', () => {
        const csp = buildContentSecurityPolicy({ supabaseUrl: 'https://abc.supabase.co/', scriptHashes: ['AAA='] })
        const directive = (name: string) => csp.split('; ').find(d => d.startsWith(`${name} `))
        expect(directive('default-src')).toBe("default-src 'self'")
        expect(directive('script-src')).toBe("script-src 'self' 'sha256-AAA='")
        expect(directive('connect-src')).toBe("connect-src 'self' blob: https://abc.supabase.co wss://abc.supabase.co")
        expect(directive('img-src')).toContain('https://image.tmdb.org')
        expect(directive('frame-src')).toBe('frame-src https://www.youtube-nocookie.com')
        expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'")
        expect(directive('object-src')).toBe("object-src 'none'")
        expect(csp).not.toContain('unsafe-eval')
        expect(directive('script-src')).not.toContain('unsafe-inline')
    })

    it('CSP ignores a missing or invalid Supabase URL', () => {
        expect(buildContentSecurityPolicy({ supabaseUrl: '' })).toContain("connect-src 'self' blob:;")
        expect(buildContentSecurityPolicy({ supabaseUrl: 'javascript:alert(1)' })).toContain("connect-src 'self' blob:;")
        expect(originOf('not a url')).toBeNull()
    })

    it('hashes executable inline scripts, not JSON data blocks or external scripts', () => {
        const html = [
            '<script type="importmap">{"imports":{}}</script>',
            '<script type="module" src="/_nuxt/entry.js" crossorigin></script>',
            '<script type="application/json" id="__NUXT_DATA__">[1]</script>',
            '<script>window.__NUXT__={}</script>',
        ].join('')
        expect(inlineScriptBodies(html)).toEqual(['{"imports":{}}', 'window.__NUXT__={}'])
    })
})

describe('timeline empty state names the active filter', () => {
    function translator(locale: 'en' | 'nl') {
        const messages = JSON.parse(readFileSync(resolve(import.meta.dirname, `../../i18n/locales/${locale}/timeline.json`), 'utf8'))
        return (key: string, params: Record<string, unknown> = {}) => {
            const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], messages)
            if (typeof value !== 'string') throw new Error(`missing ${locale} key ${key}`)
            return value.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]))
        }
    }
    const none = { types: [], statuses: [], sagas: [] }

    it('nl: type + status, as in the frame', () => {
        const t = translator('nl')
        expect(emptyFilterTitle({ ...none, types: ['series'], statuses: ['queued'] }, t, 'nl')).toBe('Je hebt geen series in je wachtrij')
        expect(emptyFilterTitle({ ...none, types: ['special'], sagas: ['ABC Saga'] }, t, 'nl')).toBe('Geen specials in de ABC Saga')
        expect(emptyFilterTitle({ ...none, types: ['movie', 'series'], statuses: ['watched'] }, t, 'nl')).toBe('Je hebt nog geen films of series gezien')
        expect(emptyFilterTitle({ ...none, statuses: ['unwatched'] }, t, 'nl')).toBe('Geen titels die je nog niet hebt gezien')
    })

    it('en: names the filter, several statuses fall back to the generic title', () => {
        const t = translator('en')
        expect(emptyFilterTitle({ ...none, types: ['series'], statuses: ['queued'] }, t, 'en')).toBe('You have no series in your queue')
        expect(emptyFilterTitle({ ...none, sagas: ['Netflix Saga', 'ABC Saga'] }, t, 'en')).toBe('No titles in the Netflix Saga or ABC Saga')
        expect(emptyFilterTitle({ ...none, statuses: ['watched', 'queued'] }, t, 'en')).toBe('No titles with these filters')
    })
})

describe('share image right-to-left', () => {
    it('anchors text at the right padding and puts the first poster on the right', () => {
        const layout = shareLayout('story')
        expect(shareTextAnchor(layout, 'ltr')).toEqual({ x: layout.padding, align: 'left' })
        expect(shareTextAnchor(layout, 'rtl')).toEqual({ x: layout.width - layout.padding, align: 'right' })

        const ltr = posterRowPositions(layout, 3)
        const rtl = posterRowPositions(layout, 3, 'rtl')
        expect(rtl).toEqual([...ltr].reverse())
        expect(rtl[0]!).toBeGreaterThan(rtl[2]!)
    })
})
