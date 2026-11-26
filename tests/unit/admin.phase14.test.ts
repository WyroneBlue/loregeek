/**
 * Phase 14 (admin): client form validation mirrors the server schemas,
 * editorial warnings never block, feature flags need a confirmation to go
 * off, recap drafts can only be drafts, and the catalog DB overlay.
 */
import { describe, expect, it } from 'vitest'
import {
    adminRecapDraftSchema,
    adminTitleUpdateSchema,
    CONFIG_VALUE_SCHEMAS,
    titleEditorialWarnings,
} from '#shared/schemas'
import { overlayTitle, overlayTitles } from '#shared/catalog/overlay'
import * as catalog from '~/data/catalog'
import { fieldMessagesFromServer, issueMessage, parseForm } from '~/utils/adminForm'
import { flagChangeNeedsConfirmation, orderedFlagKeys, planFlagChange } from '~/utils/adminFlags'
import { emptyTitleForm, expectedPhaseForYear, titleToForm, TITLE_NUMERIC_FIELDS } from '~/utils/adminTitleForm'
import type { AdminTitleRow } from '~/utils/adminTypes'
import { buildTitleRows } from '../../scripts/lib/seedMapping'

const allTitles = [...catalog.mcuTitles, ...catalog.multiverseTitles]
const rows = buildTitleRows(allTitles, 1).map((row, index) => ({ ...row, id: index + 1 })) as unknown as AdminTitleRow[]
const agentCarterRow = rows.find(row => row.slug === 'agent-carter')!

describe('title edit form (client mirrors the server schema)', () => {
    it('Agent Carter with "Pre-Phase 1" passes validation and only warns', () => {
        const form = { ...titleToForm(agentCarterRow), phase: 'Pre-Phase 1' }
        const parsed = parseForm(adminTitleUpdateSchema, form, TITLE_NUMERIC_FIELDS)
        expect(parsed.errors).toBeNull()
        const warnings = titleEditorialWarnings({ phase: form.phase, saga: form.saga || null, release_date: form.release_date, universe_code: null })
        expect(warnings.map(w => w.code)).toEqual(['phaseReleaseYearMismatch'])
        expect(expectedPhaseForYear(2015)).toBe('Phase 2')
    })

    it('a bad enum is rejected with an inline field message', () => {
        const parsed = parseForm(adminTitleUpdateSchema, { ...titleToForm(agentCarterRow), type: 'documentary', canon_level: 'canon-ish' }, TITLE_NUMERIC_FIELDS)
        expect(parsed.errors).not.toBeNull()
        expect(parsed.errors!.type).toEqual({ key: 'admin.errors.enum' })
        expect(parsed.errors!.canon_level).toEqual({ key: 'admin.errors.enum' })
    })

    it('URL fields accept https only', () => {
        for (const url of ['http://image.tmdb.org/p.jpg', 'javascript:alert(1)', 'data:text/html,x']) {
            const parsed = parseForm(adminTitleUpdateSchema, { ...titleToForm(agentCarterRow), poster_url: url }, TITLE_NUMERIC_FIELDS)
            expect(parsed.errors?.poster_url, url).toEqual({ key: 'admin.errors.httpsUrl' })
        }
        const ok = parseForm(adminTitleUpdateSchema, { ...titleToForm(agentCarterRow), poster_url: 'https://image.tmdb.org/p.jpg' }, TITLE_NUMERIC_FIELDS)
        expect(ok.errors).toBeNull()
        expect(CONFIG_VALUE_SCHEMAS.spoilerguard_download_url!.safeParse('http://example.com/app.apk').success).toBe(false)
    })

    it('a bad slug and an empty title get their own messages; empty optional fields become null', () => {
        const parsed = parseForm(adminTitleUpdateSchema, { ...titleToForm(agentCarterRow), slug: 'Agent Carter!', title: '  ' }, TITLE_NUMERIC_FIELDS)
        expect(parsed.errors!.slug).toEqual({ key: 'admin.errors.slug' })
        expect(parsed.errors!.title).toEqual({ key: 'admin.errors.required' })
        const clean = parseForm(adminTitleUpdateSchema, { ...titleToForm(agentCarterRow), trailer_url: '', runtime_minutes: '540' }, TITLE_NUMERIC_FIELDS)
        expect(clean.data).toMatchObject({ trailer_url: null, runtime_minutes: 540 })
    })

    it('every catalogue title round-trips through the form without errors or warnings', () => {
        for (const row of rows) {
            const parsed = parseForm(adminTitleUpdateSchema, { ...titleToForm(row), universe_code: row.universe_code ?? '' }, TITLE_NUMERIC_FIELDS)
            expect(parsed.errors, row.slug).toBeNull()
        }
        expect(emptyTitleForm().type).toBe('movie')
    })

    it('maps server field errors to i18n keys', () => {
        const error = { data: { statusCode: 400, data: { fieldErrors: { poster_url: ['Expected an https:// URL'], phase: ['Invalid option'] } } } }
        expect(fieldMessagesFromServer(error)).toEqual({ poster_url: { key: 'admin.errors.httpsUrl' }, phase: { key: 'admin.errors.server' } })
        expect(fieldMessagesFromServer(new Error('network'))).toBeNull()
    })

    it('size issues carry their limit', () => {
        const result = adminTitleUpdateSchema.safeParse({ mcu_relevance_score: 11 })
        expect(result.success).toBe(false)
        if (!result.success) expect(issueMessage(result.error.issues[0]!)).toEqual({ key: 'admin.errors.tooBig', params: { limit: 10 } })
    })
})

describe('feature flags: turning one off needs confirmation', () => {
    const flags = { quizzes_enabled: true, leaderboard_enabled: true, beta_thing: false }

    it('off needs confirmation, on does not', () => {
        expect(flagChangeNeedsConfirmation(true, false)).toBe(true)
        expect(flagChangeNeedsConfirmation(false, true)).toBe(false)
        expect(flagChangeNeedsConfirmation(true, true)).toBe(false)
    })

    it('plans the full new value and never saves an off-switch directly', () => {
        expect(planFlagChange(flags, 'quizzes_enabled', false)).toEqual({ kind: 'confirm', flags: { ...flags, quizzes_enabled: false } })
        expect(planFlagChange(flags, 'beta_thing', true)).toEqual({ kind: 'save', flags: { ...flags, beta_thing: true } })
        expect(planFlagChange(flags, 'quizzes_enabled', true)).toEqual({ kind: 'none' })
    })

    it('orders known flags first', () => {
        expect(orderedFlagKeys({ zeta: true, friends_enabled: true, quizzes_enabled: false })).toEqual(['quizzes_enabled', 'friends_enabled', 'zeta'])
    })
})

describe('recap drafts', () => {
    it('"Concept laten schrijven" can only store a draft', () => {
        expect(adminRecapDraftSchema.parse({ title_id: 3 })).toEqual({ title_id: 3, status: 'draft', locale: 'nl' })
        expect(adminRecapDraftSchema.safeParse({ title_id: 3, status: 'published' }).success).toBe(false)
    })
})

describe('catalog DB overlay', () => {
    const bundled = allTitles
    const thor = catalog.mcuTitles.find(title => title.slug === 'thor')!

    it('a DB row overrides bundled fields by slug and keeps catalog-only fields', () => {
        const result = overlayTitles(bundled, [{ id: 7, slug: 'thor', title: 'Thor (edited)', runtime_minutes: 120, poster_url: 'https://example.com/thor.jpg', franchise_id: 1 }])
        const merged = result.titles.find(title => title.slug === 'thor')!
        expect(merged.title).toBe('Thor (edited)')
        expect(merged.runtime_minutes).toBe(120)
        expect(merged.poster_url).toBe('https://example.com/thor.jpg')
        expect(merged.characters).toEqual(thor.characters)
        expect(result.overridden).toEqual(['thor'])
        expect(result.titles).toHaveLength(bundled.length)
        expect(result.titles.map(title => title.slug)).toEqual(bundled.map(title => title.slug))
    })

    it('an invalid DB row falls back to the bundled title', () => {
        const result = overlayTitles(bundled, [{ slug: 'thor', type: 'documentary' }, { slug: 'iron-man', release_date: 'yesterday' }])
        expect(result.titles.find(title => title.slug === 'thor')).toBe(thor)
        expect(result.rejected.sort()).toEqual(['iron-man', 'thor'])
        expect(result.overridden).toEqual([])
    })

    it('unknown DB slugs are ignored (documented rule), not appended', () => {
        const result = overlayTitles(bundled, [{ slug: 'brand-new-title', title: 'New' }, null, 'garbage', { title: 'no slug' }])
        expect(result.ignored).toEqual(['brand-new-title'])
        expect(result.titles).toHaveLength(bundled.length)
    })

    it('a null keeps required fields, clears nullable ones', () => {
        const merged = overlayTitle(thor, { title: null, release_date: null, streaming_platform: null })!
        expect(merged.title).toBe(thor.title)
        expect(merged.release_date).toBe(thor.release_date)
        expect(merged.streaming_platform).toBeNull()
    })

    it('the full DB mirror of the catalogue changes nothing', () => {
        const result = overlayTitles(bundled, buildTitleRows(bundled, 1))
        expect(result.rejected).toEqual([])
        expect(result.titles).toEqual(bundled)
    })
})
