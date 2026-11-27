import { readFileSync } from 'node:fs'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { join, resolve } from 'node:path'
import { createEvent } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { recapGenerateBodySchema } from '../../shared/schemas'
import {
    AiQuotaExceededError,
    DEFAULT_AI_DAILY_QUOTA,
    claimAiRequest,
    dedupeInflight,
    parseAiDailyQuota,
    type QuotaRpcClient,
} from '../../server/utils/aiQuota'
import { applyCors, corsAllowedOrigins, corsAppliesTo, originFrom } from '../../server/utils/cors'
import { codedError, serverFailure } from '../../server/utils/errors'
import { moderateReview, type ReviewClassifier, type ReviewModeration } from '../../server/utils/moderation'
import { SlidingWindowRateLimiter, clientIp } from '../../server/utils/rateLimit'
import { TmdbRequestError, tmdbAuth } from '../../server/utils/tmdb'
import { buildTmdbAllowlist, isCatalogTmdbTitle } from '../../server/utils/tmdbCatalog'

const ROOT = resolve(import.meta.dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

function makeEvent(options: { method?: string, url?: string, headers?: Record<string, string>, remoteAddress?: string } = {}) {
    const socket = new Socket()
    if (options.remoteAddress) Object.defineProperty(socket, 'remoteAddress', { value: options.remoteAddress })
    const req = new IncomingMessage(socket)
    req.method = options.method ?? 'GET'
    req.url = options.url ?? '/api/reviews'
    for (const [key, value] of Object.entries(options.headers ?? {})) req.headers[key.toLowerCase()] = value
    const res = new ServerResponse(req)
    return { event: createEvent(req, res), res }
}

afterEach(() => {
    vi.restoreAllMocks()
})

// ---------- MUST 1: AI spend ----------

describe('AI quota claim', () => {
    function fakeDb(answers: Array<{ data: unknown, error: { message: string } | null }>) {
        const calls: Array<{ fn: string, args: Record<string, unknown> }> = []
        const db: QuotaRpcClient = {
            rpc: async (fn, args) => {
                calls.push({ fn, args })
                return answers.shift() ?? { data: false, error: null }
            },
        }
        return { db, calls }
    }

    it('claims one slot through fn_claim_ai_request with the user, kind and limit', async () => {
        const { db, calls } = fakeDb([{ data: true, error: null }])
        await expect(claimAiRequest(db, 'user-1', 'recap', 20)).resolves.toBeUndefined()
        expect(calls).toEqual([{ fn: 'fn_claim_ai_request', args: { p_user_id: 'user-1', p_kind: 'recap', p_limit: 20 } }])
    })

    it('throws AiQuotaExceededError when the database refuses the claim', async () => {
        const { db } = fakeDb([{ data: false, error: null }])
        await expect(claimAiRequest(db, 'user-1', 'recap', 20)).rejects.toBeInstanceOf(AiQuotaExceededError)
    })

    it('fails closed on a database error (no model call without a counter)', async () => {
        const { db } = fakeDb([{ data: null, error: { message: 'boom' } }])
        const result = claimAiRequest(db, 'user-1', 'recap', 20)
        await expect(result).rejects.toThrow('fn_claim_ai_request failed')
        await expect(result).rejects.not.toBeInstanceOf(AiQuotaExceededError)
    })

    it('a quota of 0 refuses without asking the database', async () => {
        const { db, calls } = fakeDb([])
        await expect(claimAiRequest(db, 'user-1', 'recap', 0)).rejects.toBeInstanceOf(AiQuotaExceededError)
        expect(calls).toHaveLength(0)
    })

    it('reads the quota from runtime config with a safe default', () => {
        expect(parseAiDailyQuota(20)).toBe(20)
        expect(parseAiDailyQuota('5')).toBe(5)
        expect(parseAiDailyQuota(0)).toBe(0)
        for (const bad of [undefined, '', 'many', -1, 2.5, null]) expect(parseAiDailyQuota(bad)).toBe(DEFAULT_AI_DAILY_QUOTA)
        expect(DEFAULT_AI_DAILY_QUOTA).toBe(20)
        expect(read('nuxt.config.ts')).toMatch(/aiDailyQuota: 20,/)
    })
})

describe('in-flight dedupe', () => {
    function deferred<T>() {
        let resolve!: (value: T) => void
        let reject!: (error: unknown) => void
        const promise = new Promise<T>((res, rej) => {
            resolve = res
            reject = rej
        })
        return { promise, resolve, reject }
    }

    it('identical concurrent requests share one task (one model call)', async () => {
        const inflight = new Map<string, Promise<string>>()
        const gate = deferred<string>()
        const task = vi.fn(() => gate.promise)
        const all = Promise.all([1, 2, 3].map(() => dedupeInflight(inflight, 'k', task)))
        expect(task).toHaveBeenCalledTimes(1)
        gate.resolve('story')
        expect(await all).toEqual(['story', 'story', 'story'])
        expect(inflight.size).toBe(0)
    })

    it('different keys run separately, and a settled key runs again', async () => {
        const inflight = new Map<string, Promise<string>>()
        const task = vi.fn(async () => 'x')
        await Promise.all([dedupeInflight(inflight, 'a', task), dedupeInflight(inflight, 'b', task)])
        await dedupeInflight(inflight, 'a', task)
        expect(task).toHaveBeenCalledTimes(3)
    })

    it('a failure is shared and cleared', async () => {
        const inflight = new Map<string, Promise<string>>()
        const task = vi.fn(async () => {
            throw new Error('model down')
        })
        const results = await Promise.allSettled([dedupeInflight(inflight, 'k', task), dedupeInflight(inflight, 'k', task)])
        expect(results.map(r => r.status)).toEqual(['rejected', 'rejected'])
        expect(task).toHaveBeenCalledTimes(1)
        expect(inflight.size).toBe(0)
    })

    it('a joiner does not inherit the starter\'s 429: it runs with its own claim', async () => {
        const inflight = new Map<string, Promise<string>>()
        const starterGate = deferred<string>()
        const starter = vi.fn(() => starterGate.promise)
        const joiner = vi.fn(async () => 'joiner story')
        const first = dedupeInflight(inflight, 'k', starter)
        const second = dedupeInflight(inflight, 'k', joiner)
        starterGate.reject(new AiQuotaExceededError('recap', 20))
        await expect(first).rejects.toBeInstanceOf(AiQuotaExceededError)
        await expect(second).resolves.toBe('joiner story')
        expect(joiner).toHaveBeenCalledTimes(1)
    })

    it('route flow: claim before the model, one claim + one call for a double tap, 429 once the quota is used', async () => {
        // Mirrors server/api/summary/generate.post.ts: dedupeInflight(key, claim -> model).
        let used = 0
        const limit = 2
        const db: QuotaRpcClient = {
            rpc: async () => {
                if (used >= limit) return { data: false, error: null }
                used++
                return { data: true, error: null }
            },
        }
        const model = vi.fn(async (key: string) => `recap ${key}`)
        const order: string[] = []
        const inflight = new Map<string, Promise<string>>()
        const request = (key: string) => dedupeInflight(inflight, key, async () => {
            await claimAiRequest(db, 'user-1', 'recap', limit)
            order.push('claimed')
            order.push('model')
            return model(key)
        })

        expect(await Promise.all([request('a'), request('a')])).toEqual(['recap a', 'recap a'])
        expect(used).toBe(1)
        expect(model).toHaveBeenCalledTimes(1)
        expect(order).toEqual(['claimed', 'model'])
        await request('b')
        await expect(request('c')).rejects.toBeInstanceOf(AiQuotaExceededError)
        expect(model).toHaveBeenCalledTimes(2)
    })

    it('the recap route claims inside the dedupe before the model and maps the quota error to a coded 429', () => {
        const route = read('server/api/summary/generate.post.ts')
        expect(route).toContain('readZodBody(event, recapGenerateBodySchema)')
        const claimAt = route.indexOf("await claimAiRequest(db, user.id, 'recap', dailyQuota)")
        expect(claimAt).toBeGreaterThan(route.indexOf('dedupeInflight(inflightRecaps, cacheKey'))
        expect(claimAt).toBeLessThan(route.indexOf('anthropic.messages.create'))
        expect(claimAt).toBeLessThan(route.indexOf('writeRecapText('))
        expect(claimAt).toBeGreaterThan(route.indexOf('if (cachedRecap?.content)'))
        expect(route).toContain("codedError(429, 'ai_quota_exceeded'")
    })
})

describe('recap request body (Zod)', () => {
    it('fills the defaults ("Voor mij", flowing story, en)', () => {
        expect(recapGenerateBodySchema.parse({ title_id: 7 })).toEqual({ title_id: 7, mode: 'flowing-story', scope: 'for-me', locale: 'en' })
    })

    it('rejects bad ids, modes, scopes and locales', () => {
        for (const body of [{}, { title_id: 0 }, { title_id: '7' }, { title_id: 1.5 }, { title_id: 7, mode: 'essay' }, { title_id: 7, scope: 'all' }, { title_id: 7, locale: 'xx' }]) {
            expect(recapGenerateBodySchema.safeParse(body).success, JSON.stringify(body)).toBe(false)
        }
    })
})

describe('ai_requests in the migration and the export', () => {
    const sql = read('supabase/migrations/20261127000000_loregeek_redesign.sql')

    it('append-only server table with cascade, RLS on and no client access', () => {
        expect(sql).toMatch(/create table if not exists ai_requests \([\s\S]*?user_id uuid not null references auth\.users\(id\) on delete cascade/)
        expect(sql).toContain('alter table ai_requests enable row level security;')
        expect(sql).toMatch(/revoke all on generated_recaps, admin_audit_log, review_submissions, ai_requests from anon, authenticated;/)
        expect(sql).not.toMatch(/create policy [^;]* on ai_requests/)
        expect(sql).toContain('revoke execute on function fn_claim_ai_request(uuid, text, int, interval) from public, anon, authenticated;')
    })

    it('claims count and insert under a per-user advisory lock', () => {
        for (const fn of ['fn_claim_ai_request', 'fn_claim_review_submission']) {
            const body = sql.slice(sql.indexOf(`create or replace function ${fn}(`))
            const end = body.indexOf('$$;')
            expect(body.slice(0, end)).toContain('pg_advisory_xact_lock')
            expect(body.slice(0, end)).toMatch(/security definer\s+set search_path = public, pg_temp/)
        }
    })

    it('is part of the account export', () => {
        expect(read('shared/account.ts')).toContain("{ key: 'ai_requests', table: 'ai_requests', column: 'user_id' }")
    })
})

describe('90-day retention of the rate-limit logs', () => {
    const sql = read('supabase/migrations/20261127000000_loregeek_redesign.sql')
    const fn = sql.slice(sql.indexOf('create or replace function fn_purge_rate_limit_logs('))
    const body = fn.slice(0, fn.indexOf('$$;'))

    it('purges both logs after 90 days, server only', () => {
        expect(body).toContain("default interval '90 days'")
        expect(body).toMatch(/security definer\s+set search_path = public, pg_temp/)
        expect(body).toContain('delete from review_submissions where created_at < now() - p_older_than;')
        expect(body).toContain('delete from ai_requests where created_at < now() - p_older_than;')
        expect(sql).toContain('revoke execute on function fn_purge_rate_limit_logs(interval) from public, anon, authenticated;')
        expect(sql).toContain('grant execute on function fn_purge_rate_limit_logs(interval) to service_role;')
    })

    it('is scheduled daily only when pg_cron exists, next to the dispatchers', () => {
        const scheduling = sql.slice(sql.indexOf("if exists (select 1 from pg_extension where extname = 'pg_cron') then"))
        const block = scheduling.slice(0, scheduling.indexOf('end if;'))
        expect(block).toContain("cron.schedule('loregeek-purge-rate-limit-logs', '30 3 * * *', 'select public.fn_purge_rate_limit_logs()')")
        expect(block).toContain("cron.schedule('loregeek-plan-reminders'")
    })

    it('the privacy text states 90 days in every locale', () => {
        for (const locale of ['nl', 'en', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja']) {
            const profile = JSON.parse(read(`i18n/locales/${locale}/profile.json`)) as { legal: { privacy: { sections: { retention: { body: string } } } } }
            expect(profile.legal.privacy.sections.retention.body, locale).toMatch(/90/)
        }
    })
})

// ---------- SHOULD 3: reviews are server-only ----------

describe('reviews table has no client access', () => {
    const sql = read('supabase/migrations/20261127000000_loregeek_redesign.sql')

    it('drops the public policies and revokes everything from anon and authenticated', () => {
        expect(sql).toContain('drop policy if exists "reviews read approved or own" on reviews;')
        expect(sql).toContain('drop policy if exists "reviews delete own" on reviews;')
        expect(sql).toContain('revoke all on reviews from anon, authenticated;')
        // Nothing grants it back later.
        const after = sql.slice(sql.indexOf('revoke all on reviews from anon, authenticated;'))
        expect(after).not.toMatch(/grant [^;]* on reviews to/)
    })

    it('the app reads and deletes the own review through the server', () => {
        const composable = read('app/composables/useReviews.ts')
        expect(composable).not.toContain("from('reviews')")
        expect(composable).toContain("'/api/reviews/mine'")
        expect(composable).toContain('`/api/reviews/${id}`')
        expect(read('server/api/reviews/mine.get.ts')).toContain(".eq('user_id', user.id)")
        expect(read('server/api/reviews/[id].delete.ts')).toContain(".eq('user_id', user.id)")
    })
})

// ---------- SHOULD 4: rate limiter ----------

describe('rate limiter client IP and memory bound', () => {
    it('prefers x-vercel-forwarded-for, then x-real-ip, then the socket', () => {
        expect(clientIp(makeEvent({ headers: { 'x-vercel-forwarded-for': '203.0.113.1', 'x-real-ip': '203.0.113.2' }, remoteAddress: '10.0.0.1' }).event)).toBe('203.0.113.1')
        expect(clientIp(makeEvent({ headers: { 'x-real-ip': '203.0.113.2' }, remoteAddress: '10.0.0.1' }).event)).toBe('203.0.113.2')
        expect(clientIp(makeEvent({ remoteAddress: '10.0.0.1' }).event)).toBe('10.0.0.1')
        expect(clientIp(makeEvent().event)).toBe('unknown')
    })

    it('never trusts the leftmost x-forwarded-for entry', () => {
        const { event } = makeEvent({ headers: { 'x-forwarded-for': '1.1.1.1, 10.0.0.9' }, remoteAddress: '10.0.0.9' })
        expect(clientIp(event)).toBe('10.0.0.9')
    })

    it('ignores garbage in the trusted headers', () => {
        expect(clientIp(makeEvent({ headers: { 'x-vercel-forwarded-for': 'not-an-ip', 'x-real-ip': '2001:db8::1' } }).event)).toBe('2001:db8::1')
    })

    it('never holds more than maxKeys keys, evicting the least recently seen', () => {
        const limiter = new SlidingWindowRateLimiter({ limit: 5, windowMs: 60_000, maxKeys: 100 })
        for (let i = 0; i < 1_000; i++) limiter.hit(`ip-${i}`, i)
        expect(limiter.size).toBe(100)
        // The newest keys survive.
        expect(limiter.hit('ip-999', 1_000).remaining).toBe(3)
    })

    it('throttles the full sweep to once per interval', () => {
        const limiter = new SlidingWindowRateLimiter({ limit: 5, windowMs: 1_000, maxKeys: 10_000, sweepIntervalMs: 10_000 })
        const sweep = vi.spyOn(limiter, 'sweep')
        for (let t = 0; t < 9_000; t += 10) limiter.hit(`ip-${t}`, t)
        expect(sweep).toHaveBeenCalledTimes(1)
        limiter.hit('late', 10_000)
        expect(sweep).toHaveBeenCalledTimes(2)
        expect(limiter.size).toBe(1)
    })

    it('documents that windows are per instance', () => {
        expect(read('server/utils/rateLimit.ts')).toContain('Windows are PER SERVER INSTANCE')
    })
})

// ---------- SHOULD 5: TMDB proxy ----------

describe('TMDB proxy', () => {
    it('only allows catalogue titles (and catalogue seasons)', () => {
        const allow = buildTmdbAllowlist([
            { type: 'movie', tmdb_id: 1726 },
            { type: 'special', tmdb_id: 774752 },
            { type: 'series', tmdb_id: 84958 },
            { type: 'series', tmdb_id: 202555, season_number: 2 },
        ])
        expect(isCatalogTmdbTitle(1726, 'movie', null, allow)).toBe(true)
        expect(isCatalogTmdbTitle(774752, 'movie', null, allow)).toBe(true)
        expect(isCatalogTmdbTitle(84958, 'series', null, allow)).toBe(true)
        expect(isCatalogTmdbTitle(202555, 'series', 2, allow)).toBe(true)
        expect(isCatalogTmdbTitle(202555, 'series', 9, allow)).toBe(false)
        expect(isCatalogTmdbTitle(1726, 'series', null, allow)).toBe(false)
        expect(isCatalogTmdbTitle(550, 'movie', null, allow)).toBe(false)
    })

    it('the bundled catalogue covers every MCU and multiverse title', () => {
        const titles = [
            ...JSON.parse(read('data/mcu-titles.json')) as Array<{ type: string, tmdb_id: number, season_number: number | null }>,
            ...JSON.parse(read('data/multiverse-titles.json')) as Array<{ type: string, tmdb_id: number, season_number: number | null }>,
        ]
        expect(titles.length).toBe(95)
        for (const title of titles) {
            const type = title.type === 'series' ? 'series' : 'movie'
            expect(isCatalogTmdbTitle(title.tmdb_id, type, title.season_number ?? null)).toBe(true)
            expect(isCatalogTmdbTitle(title.tmdb_id, type)).toBe(true)
        }
        expect(isCatalogTmdbTitle(550, 'movie')).toBe(false)
    })

    it('prefers the v4 read token as a Bearer header, falls back to api_key', () => {
        expect(tmdbAuth({ readToken: 'v4', apiKey: 'v3' })).toEqual({ headers: { Authorization: 'Bearer v4' }, query: {} })
        expect(tmdbAuth({ apiKey: 'v3' })).toEqual({ headers: {}, query: { api_key: 'v3' } })
        expect(tmdbAuth({})).toBeNull()
    })

    it('errors carry the path and status only, never a URL or key', () => {
        const error = new TmdbRequestError('/movie/1726/credits', 401)
        expect(error.message).toBe('TMDB request /movie/1726/credits failed (401)')
        const tmdb = read('server/utils/tmdb.ts')
        expect(tmdb).not.toMatch(/query: \{ api_key: getTmdbApiKey\(\)/)
        expect(read('server/api/tmdb/enrich.post.ts')).not.toMatch(/console\.error\([^)]*, e\)/)
    })

    it('the unused /api/tmdb/:id route is gone and the client uses the API base', () => {
        expect(() => read('server/api/tmdb/[tmdbId]/index.get.ts')).toThrow()
        const composable = read('app/composables/useTMDB.ts')
        expect(composable).toContain('useApi()')
        expect(composable).not.toContain('$fetch')
    })
})

// ---------- SHOULD 6: moderation ----------

describe('review moderation with a mocked classifier', () => {
    const context = { titleName: 'Thor' }
    function classifier(result: Partial<ReviewModeration> = {}) {
        return vi.fn<ReviewClassifier>(async () => ({ status: 'approved', source: 'ai', reason: 'fine', spoilerEstimate: false, ...result }))
    }

    it('a clean review is classified (status + estimate) in exactly one call, not auto-approved', async () => {
        const classify = classifier({ status: 'flagged', reason: 'borderline', spoilerEstimate: true })
        const result = await moderateReview('Hemsworth is perfect gecast, de scènes op aarde zijn grappig.', 'nl', context, classify)
        expect(classify).toHaveBeenCalledTimes(1)
        expect(classify).toHaveBeenCalledWith('Hemsworth is perfect gecast, de scènes op aarde zijn grappig.', 'nl', context)
        expect(result).toEqual({ status: 'flagged', source: 'ai', reason: 'borderline', spoilerEstimate: true })
    })

    it('short or single-url reviews also take one classifier call', async () => {
        const classify = classifier()
        await moderateReview('Top film!!', 'nl', context, classify)
        await moderateReview('Mooi interview: https://example.com/interview over de film en de cast.', 'nl', context, classify)
        expect(classify).toHaveBeenCalledTimes(2)
    })

    it('heuristic rejects never call the classifier', async () => {
        const classify = classifier()
        const rejected = [
            'Kijk hier bit.ly/abc voor meer info over deze film en de rest.',
            'Links: https://a.example and https://b.example in een review over de film.',
            'Geweldiggggggggg wat een film was dit zeg, echt een aanrader.',
            'DIT IS ECHT DE BESTE FILM DIE IK OOIT HEB GEZIEN IN MIJN HELE LEVEN',
        ]
        for (const body of rejected) expect((await moderateReview(body, 'nl', context, classify)).status).toBe('rejected')
        expect(classify).not.toHaveBeenCalled()
    })
})

// ---------- SHOULD 7: atomic review rate limit ----------

describe('review submissions are claimed atomically', () => {
    it('the route claims through fn_claim_review_submission instead of count-then-insert', () => {
        const route = read('server/api/reviews/index.post.ts')
        expect(route).toContain("db.rpc('fn_claim_review_submission'")
        expect(route).not.toContain(".from('review_submissions')")
        expect(route).toContain("codedError(429, 'review_rate_limited'")
        expect(route.indexOf("fn_claim_review_submission")).toBeLessThan(route.indexOf('moderateReview('))
    })
})

// ---------- SHOULD 8: CORS ----------

describe('CORS on /api/*', () => {
    const allowed = corsAllowedOrigins({ webOrigin: 'https://mcu.loregeek.com/', apiBase: '' })

    it('allowlists the Capacitor origins plus the configured web origin', () => {
        expect([...allowed].sort()).toEqual(['capacitor://localhost', 'https://localhost', 'https://mcu.loregeek.com'])
        expect(corsAllowedOrigins({ apiBase: 'https://api.example.com/base' }).has('https://api.example.com')).toBe(true)
        expect(originFrom('javascript:alert(1)')).toBeNull()
        expect(originFrom('')).toBeNull()
    })

    it('answers an allowed preflight with 204 and the allowed methods and headers', () => {
        const { event, res } = makeEvent({ method: 'OPTIONS', url: '/api/reviews', headers: { Origin: 'https://localhost', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization, content-type' } })
        expect(applyCors(event, allowed)).toBe(true)
        expect(res.statusCode).toBe(204)
        expect(res.getHeader('access-control-allow-origin')).toBe('https://localhost')
        expect(res.getHeader('access-control-allow-headers')).toBe('Authorization, Content-Type')
        expect(String(res.getHeader('access-control-allow-methods'))).toContain('DELETE')
        expect(res.getHeader('vary')).toBe('Origin')
    })

    it('refuses a preflight from another origin with 403 and no allow headers', () => {
        const { event, res } = makeEvent({ method: 'OPTIONS', url: '/api/reviews/mine', headers: { Origin: 'https://evil.example' } })
        expect(applyCors(event, allowed)).toBe(true)
        expect(res.statusCode).toBe(403)
        expect(res.getHeader('access-control-allow-origin')).toBeUndefined()
    })

    it('echoes an allowed origin on normal requests, never `*`, and leaves others alone', () => {
        const ok = makeEvent({ method: 'POST', url: '/api/reviews', headers: { Origin: 'capacitor://localhost' } })
        expect(applyCors(ok.event, allowed)).toBe(false)
        expect(ok.res.getHeader('access-control-allow-origin')).toBe('capacitor://localhost')
        const other = makeEvent({ method: 'GET', url: '/api/reviews', headers: { Origin: 'https://evil.example' } })
        expect(applyCors(other.event, allowed)).toBe(false)
        expect(other.res.getHeader('access-control-allow-origin')).toBeUndefined()
    })

    it('skips the poster route (it keeps `*`) and non-API paths', () => {
        expect(corsAppliesTo('/api/poster/w500/a.jpg')).toBe(false)
        expect(corsAppliesTo('/timeline')).toBe(false)
        expect(corsAppliesTo('/api/tmdb/1726/credits?type=movie')).toBe(true)
        expect(read('server/api/poster/[...path].get.ts')).toContain("'Access-Control-Allow-Origin': '*'")
    })
})

// ---------- SMALLs ----------

describe('coded errors', () => {
    it('serverFailure logs the cause and returns a generic coded 500', () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {})
        const error = serverFailure('reviews.list', { message: 'relation "reviews" does not exist' })
        expect(error.statusCode).toBe(500)
        expect(error.message).toBe('Something went wrong')
        expect(error.data).toEqual({ code: 'server_error' })
        expect(JSON.stringify(error)).not.toContain('relation')
        expect(log).toHaveBeenCalledWith('[reviews.list]', 'relation "reviews" does not exist')
    })

    it('codedError carries the code', () => {
        expect(codedError(429, 'ai_quota_exceeded', 'x').data).toEqual({ code: 'ai_quota_exceeded' })
    })

    it('the public routes no longer send raw database messages', () => {
        for (const file of ['server/api/reviews/index.get.ts', 'server/api/reviews/index.post.ts', 'server/api/config.get.ts', 'server/api/reviews/[id]/report.post.ts', 'server/utils/reviews.ts']) {
            expect(read(file), file).not.toMatch(/message: \w*[eE]rror\.message/)
        }
    })

    it('reports: approved reviews only, a daily cap, and no status in the response', () => {
        const route = read('server/api/reviews/[id]/report.post.ts')
        expect(route).toContain("review.status !== 'approved'")
        expect(route).toContain('const REPORTS_PER_DAY = 20')
        expect(route).not.toMatch(/return \{[^}]*status/)
        expect(route).not.toMatch(/return \{[^}]*report_count/)
    })
})

describe('native hardening', () => {
    it('widget and notification routes go through safeRedirect', () => {
        const bridges = read('app/plugins/native/bridges.ts')
        expect(bridges).toContain("import { safeRedirect } from '~/utils/authErrors'")
        expect(bridges).toMatch(/const path = safeRedirect\(route\)\s+if \(path\) void navigateTo\(path\)/)
    })

    it('backup and device transfer exclude the WebView storage and shared prefs', () => {
        const manifest = read('android/app/src/main/AndroidManifest.xml')
        expect(manifest).toContain('android:allowBackup="false"')
        expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"')
        expect(manifest).toContain('android:fullBackupContent="@xml/backup_rules"')
        const rules = read('android/app/src/main/res/xml/data_extraction_rules.xml')
        for (const section of ['cloud-backup', 'device-transfer']) {
            const block = rules.slice(rules.indexOf(`<${section}>`), rules.indexOf(`</${section}>`))
            expect(block).toContain('<exclude domain="root" path="." />')
            expect(block).toContain('<exclude domain="sharedpref" path="." />')
        }
        expect(read('android/app/src/main/res/xml/backup_rules.xml')).toContain('<exclude domain="root" path="app_webview/" />')
    })

    it('SpoilerGuard is only called when its signing certificate is pinned', () => {
        const plugin = read('android/app/src/main/java/com/loregeek/mcu/plugins/SpoilerGuardPlugin.java')
        expect(plugin).toContain('hasSigningCertificate(PACKAGE, hexToBytes(digest), PackageManager.CERT_INPUT_SHA256)')
        expect(plugin).toContain('BuildConfig.SPOILERGUARD_CERT_SHA256')
        expect(plugin).toMatch(/if \(!isTrustedSigner\(context\)\) return status;\s+int version = providerVersion\(context\);/)
        expect(plugin).toContain('!isTrustedSigner(context) || providerVersion(context) < PROTOCOL_VERSION')
        const gradle = read('android/app/build.gradle')
        expect(gradle).toContain("project.findProperty('spoilerGuardCertSha256') ?: '4f8a62d1ab894ae01c2e359aed9c11b5d1ab9e7c7c5a845fc12bb7b877a08c86'")
        expect(gradle).toMatch(/buildFeatures \{\s+buildConfig true\s+\}/)
        expect(read('docs/spoilerguard-contract.md')).toContain('### 4.1 The pin in the other direction')
    })
})
