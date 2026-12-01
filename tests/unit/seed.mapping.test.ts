/**
 * Seed mapping (scripts/lib/seedMapping.ts) and the local-only target guard
 * (scripts/lib/supabaseTarget.ts).
 */
import { describe, expect, it } from 'vitest'
import * as catalog from '~/data/catalog'
import {
    buildContextSummaryRows,
    buildLocationRows,
    buildQuizRows,
    buildTitleLocationRows,
    buildTitleRows,
    idFor,
    SEED_QUIZ_ID_LIMIT,
} from '../../scripts/lib/seedMapping'
import { isLocalUrl, resolveRemoteTarget } from '../../scripts/lib/supabaseTarget'
import { quizQuestions } from '../../server/data/quiz'

const allTitles = [...catalog.mcuTitles, ...catalog.multiverseTitles]
const slugToId = new Map(allTitles.map((t, index) => [t.slug, index + 1]))

describe('seed mapping', () => {
    it('throws on an unknown slug', () => {
        expect(() => idFor('not-a-title', slugToId, 'test')).toThrow(/not-a-title/)
    })

    it('maps all 125 titles to the mcu environment, keeping universe_code for multiverse titles', () => {
        const rows = buildTitleRows(allTitles, 7)
        expect(rows).toHaveLength(125)
        expect(rows.every(r => r.franchise_id === 7)).toBe(true)
        expect(rows.filter(r => r.universe_code !== null)).toHaveLength(27)
        expect(rows.find(r => r.slug === 'logan-fox')?.universe_code).toBe('fox-verse')
        expect(rows.find(r => r.slug === 'iron-man')?.universe_code).toBeNull()
        expect(rows.find(r => r.slug === 'loki-season-2')).toMatchObject({ series_key: 'loki', season_number: 2 })
        expect(rows.find(r => r.slug === 'agent-carter')).toMatchObject({ phase: 'Phase 2', saga: 'Infinity Saga' })
        expect(Object.keys(rows[0]!)).not.toContain('characters')
        expect(Object.keys(rows[0]!)).not.toContain('retcon_mention_slugs')
    })

    it('fills retconned_by with ids only in the second pass', () => {
        expect(buildTitleRows(allTitles, 1).every(r => r.retconned_by === null)).toBe(true)
        const second = buildTitleRows(allTitles, 1, slugToId)
        expect(second.find(r => r.slug === 'spider-man-brand-new-day')?.retconned_by).toEqual([slugToId.get('spider-man-no-way-home')])
        expect(second.find(r => r.slug === 'agents-of-shield-season-7')?.retconned_by).toEqual([])
        expect(second.find(r => r.slug === 'thor')?.retconned_by).toBeNull()
    })

    it('keeps quiz ids from the data file and refuses ids in the admin range', () => {
        const rows = buildQuizRows(quizQuestions, slugToId, 1)
        expect(rows.map(r => r.id)).toEqual(quizQuestions.map(q => q.id))
        expect(rows[0]?.title_id).toBe(slugToId.get(quizQuestions[0]!.title_slug))
        const tooHigh = [{ ...quizQuestions[0]!, id: SEED_QUIZ_ID_LIMIT }]
        expect(() => buildQuizRows(tooHigh, slugToId, 1)).toThrow(/below/)
    })

    it('publishes recaps; the Doomsday stub carries prerequisites without text', () => {
        const rows = buildContextSummaryRows(catalog.contextSummaries, slugToId)
        expect(rows.every(r => r.status === 'published')).toBe(true)
        const doomsday = rows.find(r => r.title_id === slugToId.get('avengers-doomsday'))
        expect(doomsday?.summary_text).toBeNull()
        expect(doomsday?.prerequisite_title_ids).toHaveLength(8)
    })

    it('maps location spoiler slugs to ids and marks the first title as primary', () => {
        const earth = buildLocationRows(catalog.locations, slugToId).find(l => l.code === 'earth')
        expect(earth?.spoiler_after_title_id).toBe(slugToId.get('the-avengers'))
        expect(earth?.description_safe).toBeTruthy()
        const links = buildTitleLocationRows(catalog.locations, slugToId).filter(l => l.location_code === 'earth')
        expect(links.filter(l => l.is_primary)).toHaveLength(1)
    })
})

describe('supabase target guard', () => {
    it('only treats the local machine as local', () => {
        expect(isLocalUrl('http://127.0.0.1:56321')).toBe(true)
        expect(isLocalUrl('http://localhost:54321')).toBe(true)
        expect(isLocalUrl('https://abcdefgh.supabase.co')).toBe(false)
        expect(isLocalUrl('http://127.0.0.1.evil.example')).toBe(false)
        expect(isLocalUrl('not a url')).toBe(false)
    })

    const env = { SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_SERVICE_KEY: 'service' }

    it('ignores the remote env without --remote', () => {
        expect(resolveRemoteTarget({ argv: [], env, allowRemote: true })).toBeNull()
    })

    it('needs --remote plus a matching confirmation', () => {
        expect(() => resolveRemoteTarget({ argv: ['--remote'], env, allowRemote: true })).toThrow(/LOREGEEK_CONFIRM_REMOTE=abcdefgh\.supabase\.co/)
        expect(() => resolveRemoteTarget({ argv: ['--remote'], env: { ...env, LOREGEEK_CONFIRM_REMOTE: 'yes' }, allowRemote: true })).toThrow()
        const target = resolveRemoteTarget({ argv: ['--remote'], env: { ...env, LOREGEEK_CONFIRM_REMOTE: 'abcdefgh.supabase.co' }, allowRemote: true })
        expect(target).toMatchObject({ url: env.SUPABASE_URL, remote: true })
    })

    it('never allows --remote for local-only scripts', () => {
        expect(() => resolveRemoteTarget({ argv: ['--remote'], env, allowRemote: false })).toThrow(/never/)
    })
})
