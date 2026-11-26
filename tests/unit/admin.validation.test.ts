/**
 * Admin validation (phase 1 server base): hard Zod errors for required fields,
 * enums and formats; editorial rules only produce warnings.
 */
import { describe, expect, it } from 'vitest'
import {
    adminBadgeCreateSchema,
    adminConfigBodySchema,
    adminProviderCreateSchema,
    adminQuizCreateSchema,
    adminReviewUpdateSchema,
    adminSummaryCreateSchema,
    adminTitleCreateSchema,
    adminTitleUpdateSchema,
    CONFIG_VALUE_SCHEMAS,
    httpsUrlSchema,
    summaryEditorialWarnings,
    titleEditorialWarnings,
} from '#shared/schemas'
import * as catalog from '~/data/catalog'
import { buildTitleRows } from '../../scripts/lib/seedMapping'
import { isApiPath } from '~/composables/useApi'
import { parseOrThrow, zodFieldErrors } from '../../server/utils/validate'

const titleRows = buildTitleRows([...catalog.mcuTitles, ...catalog.multiverseTitles], 1)

function titleRow(slug: string) {
    const row = titleRows.find(r => r.slug === slug)
    if (!row) throw new Error(`missing ${slug}`)
    return row
}

function thrown(fn: () => unknown): { statusCode?: number, data?: { fieldErrors?: Record<string, string[]> } } {
    try {
        fn()
    } catch (error) {
        return error as { statusCode?: number, data?: { fieldErrors?: Record<string, string[]> } }
    }
    throw new Error('expected a throw')
}

describe('parseOrThrow', () => {
    it('rejects a bad enum with a 400 and a field error', () => {
        const error = thrown(() => parseOrThrow(adminTitleCreateSchema, { ...titleRow('thor'), type: 'documentary' }))
        expect(error.statusCode).toBe(400)
        expect(Object.keys(error.data?.fieldErrors ?? {})).toEqual(['type'])
    })

    it('reports every missing required field', () => {
        const error = thrown(() => parseOrThrow(adminTitleCreateSchema, {}))
        expect(Object.keys(error.data?.fieldErrors ?? {}).sort()).toEqual(['release_status', 'slug', 'title', 'type'])
    })

    it('returns parsed data and strips unknown keys', () => {
        const parsed = parseOrThrow(adminReviewUpdateSchema, { status: 'approved', id: 5, moderation: {} })
        expect(parsed).toEqual({ status: 'approved' })
    })

    it('groups nested issues by dotted path', () => {
        const result = adminBadgeCreateSchema.safeParse({
            code: 'Bad Code', name: 'x', description: 'y', icon: '🛡️', category: 'artifact',
            rule: { type: 'watch_all', slugs: [] }, sort_order: 1,
        })
        expect(result.success).toBe(false)
        if (!result.success) {
            expect(Object.keys(zodFieldErrors(result.error)).sort()).toEqual(['code', 'icon', 'rule.slugs'])
        }
    })
})

describe('admin title schema', () => {
    it('accepts every catalogue title without editorial warnings', () => {
        for (const row of titleRows) {
            const parsed = adminTitleCreateSchema.parse(row)
            expect(titleEditorialWarnings(parsed), row.slug).toEqual([])
        }
    })

    it('Agent Carter with "Pre-Phase 1" passes the schema but gets an editorial warning', () => {
        const parsed = adminTitleCreateSchema.parse({ ...titleRow('agent-carter'), phase: 'Pre-Phase 1' })
        expect(parsed.phase).toBe('Pre-Phase 1')
        expect(titleEditorialWarnings(parsed)).toEqual([
            { field: 'phase', code: 'phaseReleaseYearMismatch', params: { phase: 'Pre-Phase 1', year: 2015 } },
        ])
    })

    it('warns when the saga does not match the phase', () => {
        const parsed = adminTitleCreateSchema.parse({ ...titleRow('thor'), saga: 'Multiverse Saga' })
        expect(titleEditorialWarnings(parsed).map(w => w.code)).toEqual(['sagaPhaseMismatch'])
    })

    it('rejects an unknown phase label, a bad slug and a bad URL', () => {
        const result = adminTitleCreateSchema.safeParse({ ...titleRow('thor'), phase: 'Phase 7', slug: 'Thor!', poster_url: 'not a url' })
        expect(result.success).toBe(false)
        if (!result.success) expect(Object.keys(zodFieldErrors(result.error)).sort()).toEqual(['phase', 'poster_url', 'slug'])
    })

    it('requires series_key and season_number together', () => {
        expect(adminTitleCreateSchema.safeParse({ ...titleRow('thor'), series_key: 'thor' }).success).toBe(false)
        expect(adminTitleUpdateSchema.safeParse({ series_key: 'loki', season_number: 3 }).success).toBe(true)
    })

    it('rejects an empty update', () => {
        expect(adminTitleUpdateSchema.safeParse({}).success).toBe(false)
        expect(adminTitleUpdateSchema.safeParse({ unknown_column: 1 }).success).toBe(false)
    })
})

describe('admin URL fields are https only', () => {
    const hostile = ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,<script>alert(1)</script>', 'http://example.com/a.jpg', 'ftp://example.com/x', 'vbscript:msgbox(1)']

    it.each(['poster_url', 'backdrop_url', 'trailer_url', 'streaming_url'])('titles.%s rejects non-https schemes', (field) => {
        for (const url of hostile) {
            expect(adminTitleCreateSchema.safeParse({ ...titleRow('thor'), [field]: url }).success, `${field}=${url}`).toBe(false)
        }
        expect(adminTitleCreateSchema.safeParse({ ...titleRow('thor'), [field]: 'https://example.com/a.jpg' }).success).toBe(true)
    })

    it.each(['base_url', 'logo_url'])('ticket_providers.%s rejects non-https schemes', (field) => {
        const base = { code: 'test-cinema', name: 'Test', country_codes: ['NL'] }
        for (const url of hostile) {
            expect(adminProviderCreateSchema.safeParse({ ...base, [field]: url }).success, `${field}=${url}`).toBe(false)
        }
        expect(adminProviderCreateSchema.safeParse({ ...base, [field]: 'https://example.com' }).success).toBe(true)
    })

    it('the shared https schema rejects javascript: (z.url() alone accepts it)', () => {
        expect(httpsUrlSchema.safeParse('javascript:alert(1)').success).toBe(false)
        expect(CONFIG_VALUE_SCHEMAS.spoilerguard_download_url!.safeParse('javascript:alert(1)').success).toBe(false)
    })
})

describe('other admin schemas', () => {
    it('quiz: answer_index must point at an option', () => {
        const base = { title_id: 1, question: 'Q?', options: ['A', 'B'], difficulty: 'easy' }
        expect(adminQuizCreateSchema.safeParse({ ...base, answer_index: 1 }).success).toBe(true)
        expect(adminQuizCreateSchema.safeParse({ ...base, answer_index: 2 }).success).toBe(false)
        expect(adminQuizCreateSchema.safeParse({ ...base, answer_index: 0, difficulty: 'insane' }).success).toBe(false)
    })

    it('badges from the seed file pass the admin schema', () => {
        for (const badge of catalog.badges) expect(adminBadgeCreateSchema.safeParse(badge).success, badge.code).toBe(true)
    })

    it('summaries default to draft; a published one without text only warns', () => {
        expect(adminSummaryCreateSchema.parse({ title_id: 1 }).status).toBe('draft')
        const published = adminSummaryCreateSchema.parse({ title_id: 1, status: 'published' })
        expect(summaryEditorialWarnings(published).map(w => w.code)).toEqual(['publishedWithoutText'])
    })

    it('config: known keys validate their value', () => {
        expect(adminConfigBodySchema.safeParse({ description: 'x' }).success).toBe(false)
        expect(CONFIG_VALUE_SCHEMAS.features!.safeParse({ quizzes_enabled: 'yes' }).success).toBe(false)
        expect(CONFIG_VALUE_SCHEMAS.spoilerguard_download_url!.safeParse('').success).toBe(true)
        expect(CONFIG_VALUE_SCHEMAS.spoilerguard_download_url!.safeParse('ftp:/nope').success).toBe(false)
    })
})

describe('useApi path guard', () => {
    it('only allows same-origin API paths, so the bearer token never leaves the API', () => {
        expect(isApiPath('/api/reviews')).toBe(true)
        expect(isApiPath('https://evil.example/api')).toBe(false)
        expect(isApiPath('//evil.example/api')).toBe(false)
        expect(isApiPath('/\\evil.example')).toBe(false)
        expect(isApiPath('api/reviews')).toBe(false)
    })
})
