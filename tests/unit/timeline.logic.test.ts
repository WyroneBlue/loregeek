import { describe, expect, it } from 'vitest'
import {
    activeFilterCount,
    applyFilters,
    countByType,
    emptyFilters,
    groupByPhase,
    mergeProgressEntries,
    OLD_SLUG_REDIRECTS,
    pruneFilters,
    resolveOldSlug,
    sagasIn,
    selectHereSlug,
    selectMissedSlugs,
    sortTitles,
    titleRedirectPath,
    titlesForMode,
    type WatchStatus,
} from '#shared/catalog'
import * as catalog from '~/data/catalog'
import { LEGACY_KEYS, migrateLegacyStorage, STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'

const lookup = (entries: Record<string, WatchStatus>) => (slug: string) => entries[slug]

const hoofdverhaal = titlesForMode(catalog.mcuTitles, 'in_depth')
const release = sortTitles(hoofdverhaal, 'release')
const story = sortTitles(hoofdverhaal, 'story')

describe('"Hier ben je"', () => {
    it('is the next unwatched title in release order (Thor after three watched)', () => {
        const status = lookup({ 'iron-man': 'watched', 'the-incredible-hulk': 'watched', 'iron-man-2': 'watched' })
        expect(selectHereSlug(release, status)).toBe('thor')
    })

    it('skips skipped titles and moves on after a tick', () => {
        const status = lookup({ 'iron-man': 'watched', 'the-incredible-hulk': 'skipped', 'iron-man-2': 'watched', 'thor': 'watched' })
        expect(selectHereSlug(release, status)).toBe('captain-america-the-first-avenger')
    })

    it('treats queued as not watched yet', () => {
        expect(selectHereSlug(release, lookup({ 'iron-man': 'queued' }))).toBe('iron-man')
    })

    it('follows the story order in the chronological view', () => {
        expect(selectHereSlug(story, lookup({}))).toBe('captain-america-the-first-avenger')
    })

    it('starts at profiles.here_title_id and leaves earlier titles open', () => {
        expect(selectHereSlug(release, lookup({}), 'black-panther')).toBe('black-panther')
        expect(selectHereSlug(release, lookup({ 'black-panther': 'watched' }), 'black-panther')).not.toBe('iron-man')
    })

    it('sits right after the last watched title; open titles before it are missed', () => {
        const status = lookup({ 'iron-man': 'watched', 'thor': 'watched' })
        expect(selectHereSlug(release, status)).toBe('captain-america-the-first-avenger')
        expect([...selectMissedSlugs(release, status)]).toEqual(['the-incredible-hulk', 'iron-man-2'])
    })

    it('never counts skipped titles or titles before a jump-in anchor as missed', () => {
        const status = lookup({ 'iron-man': 'watched', 'the-incredible-hulk': 'skipped', 'thor': 'watched' })
        expect([...selectMissedSlugs(release, status)]).toEqual(['iron-man-2'])
        const jumped = lookup({ 'black-panther': 'watched' })
        expect(selectMissedSlugs(release, jumped, 'black-panther').size).toBe(0)
        expect(selectMissedSlugs(release, lookup({})).size).toBe(0)
    })

    it('ignores titles that are not released yet', () => {
        const status = lookup(Object.fromEntries(release.filter(t => t.release_status === 'released').map(t => [t.slug, 'watched' as const])))
        expect(selectHereSlug(release, status)).toBeNull()
    })
})

describe('story order of titles that are not out yet', () => {
    it('come last, in release order, whatever their story_order says', () => {
        const firstUnreleased = story.findIndex(title => title.release_status !== 'released')
        const tail = story.slice(firstUnreleased)
        expect(tail.every(title => title.release_status !== 'released')).toBe(true)
        expect(tail.map(title => title.slug)).toEqual(release.filter(title => title.release_status !== 'released').map(title => title.slug))
        expect(story.findIndex(title => title.slug === 'spider-man-brand-new-day')).toBeLessThan(firstUnreleased)
    })

    it('use their story_order once they are out', () => {
        const out = hoofdverhaal.map(title => (title.slug === 'avengers-doomsday' ? { ...title, release_status: 'released' as const, story_order: 0 } : title))
        expect(sortTitles(out, 'story')[0]?.slug).toBe('avengers-doomsday')
    })
})

describe('titles without a phase', () => {
    it('form one group after Phase 6, in release order', () => {
        const groups = [...groupByPhase(release)]
        expect(groups.at(-2)?.[0]).toBe('Phase 6')
        expect(groups.at(-1)?.[0]).toBeNull()
        expect(groups.at(-1)?.[1].map(title => title.slug)).toEqual(['x-men-2028', 'ghost-rider', 'black-panther-3'])
        expect(groups.reduce((sum, [, titles]) => sum + titles.length, 0)).toBe(release.length)
    })
})

describe('filters', () => {
    const none = lookup({})

    it('nothing selected shows everything', () => {
        expect(applyFilters(hoofdverhaal, emptyFilters(), none)).toHaveLength(73)
        expect(activeFilterCount(emptyFilters())).toBe(0)
    })

    it('counts per type in Hoofdverhaal: films 43, series 25, specials 5', () => {
        expect(countByType(hoofdverhaal)).toEqual({ movie: 43, series: 25, special: 5 })
    })

    it('combines groups with AND and values with OR', () => {
        const status = lookup({ 'loki': 'queued', 'iron-man': 'queued', 'thor': 'watched' })
        const series = applyFilters(hoofdverhaal, { types: ['series'], statuses: ['queued'], sagas: [], characters: [], teams: [] }, status)
        expect(series.map(t => t.slug)).toEqual(['loki'])
        const either = applyFilters(hoofdverhaal, { types: [], statuses: ['queued', 'watched'], sagas: [], characters: [], teams: [] }, status)
        expect(either.map(t => t.slug).sort()).toEqual(['iron-man', 'loki', 'thor'])
    })

    it('"Nog niet gezien" excludes watched and skipped but keeps queued', () => {
        const status = lookup({ 'iron-man': 'watched', 'thor': 'skipped', 'loki': 'queued' })
        const open = applyFilters(hoofdverhaal, { types: [], statuses: ['unwatched'], sagas: [], characters: [], teams: [] }, status).map(t => t.slug)
        expect(open).toContain('loki')
        expect(open).not.toContain('iron-man')
        expect(open).not.toContain('thor')
        expect(open).toHaveLength(71)
    })

    it('can produce an empty result (series in the queue when none are queued)', () => {
        expect(applyFilters(hoofdverhaal, { types: ['series'], statuses: ['queued'], sagas: [], characters: [], teams: [] }, none)).toEqual([])
    })

    it('saga filter and mode pruning', () => {
        const alles = titlesForMode(catalog.mcuTitles, 'extreme')
        expect(sagasIn(hoofdverhaal)).toEqual(['Infinity Saga', 'Multiverse Saga'])
        expect(sagasIn(alles)).toEqual(['Infinity Saga', 'Multiverse Saga', 'Netflix Saga', 'ABC Saga'])
        const netflix = applyFilters(alles, { types: [], statuses: [], sagas: ['Netflix Saga'], characters: [], teams: [] }, none)
        expect(netflix).toHaveLength(13)
        const pruned = pruneFilters({ types: ['series', 'special'], statuses: ['queued'], sagas: ['Netflix Saga', 'Infinity Saga'], characters: [], teams: [] }, titlesForMode(catalog.mcuTitles, 'simple'))
        expect(pruned).toEqual({ types: [], statuses: ['queued'], sagas: ['Infinity Saga'], characters: [], teams: [] })
    })
})

describe('sync merge', () => {
    it('watched wins, otherwise the newest change wins', () => {
        const merged = mergeProgressEntries(
            { a: { status: 'watched', at: '2026-01-01' }, b: { status: 'queued', at: '2026-01-01' }, c: { status: 'skipped', at: '2026-03-01' } },
            { a: { status: 'skipped', at: '2026-05-01' }, b: { status: 'skipped', at: '2026-02-01' }, c: { status: 'queued', at: '2026-02-01' }, d: { status: 'watched', at: '2026-01-01' } },
        )
        expect(Object.fromEntries(Object.entries(merged).map(([slug, entry]) => [slug, entry.status]))).toEqual({
            a: 'watched',
            b: 'skipped',
            c: 'skipped',
            d: 'watched',
        })
    })
})

describe('old slug redirects', () => {
    const mcuSlugs = new Set(catalog.mcuTitles.map(t => t.slug))
    const multiverseSlugs = new Set(catalog.multiverseTitles.map(t => t.slug))

    it('covers the 18 renamed titles (13 Fox + 5 Sony), all pointing at existing multiverse slugs', () => {
        const entries = Object.entries(OLD_SLUG_REDIRECTS)
        expect(entries).toHaveLength(18)
        expect(entries.filter(([, to]) => to.endsWith('-sony'))).toHaveLength(5)
        for (const [from, to] of entries) {
            expect(multiverseSlugs.has(to), to).toBe(true)
            expect(mcuSlugs.has(from) || multiverseSlugs.has(from), from).toBe(false)
        }
    })

    it('maps title paths', () => {
        expect(titleRedirectPath('/title/logan')).toBe('/title/logan-fox')
        expect(titleRedirectPath('/title/x-men-fox')).toBe('/title/x-men')
        expect(titleRedirectPath('/title/venom/')).toBe('/title/venom-sony')
        expect(titleRedirectPath('/title/iron-man')).toBeNull()
        expect(titleRedirectPath('/timeline')).toBeNull()
        expect(resolveOldSlug('toString')).toBeNull()
    })
})

class MemoryStorage implements KeyValueStorage {
    data = new Map<string, string>()
    getItem(key: string) {
        return this.data.get(key) ?? null
    }

    setItem(key: string, value: string) {
        this.data.set(key, value)
    }

    removeItem(key: string) {
        this.data.delete(key)
    }
}

describe('legacy localStorage migration', () => {
    it('reads ck:mode and ck:sortBy once, then removes every old key', () => {
        const storage = new MemoryStorage()
        storage.setItem('ck:mode', 'extreme')
        storage.setItem('experience_mode', 'simple')
        storage.setItem('ck:sortBy', 'story')
        storage.setItem('ck:viewMode', 'universe')
        expect(migrateLegacyStorage(storage)).toEqual({ mode: 'extreme', order: 'story' })
        expect(storage.getItem(STORAGE_KEYS.mode)).toBe('"extreme"')
        expect(storage.getItem(STORAGE_KEYS.order)).toBe('"story"')
        for (const key of LEGACY_KEYS) expect(storage.getItem(key)).toBeNull()

        // Never again, even if an old build writes the key back.
        storage.setItem('ck:mode', 'simple')
        expect(migrateLegacyStorage(storage)).toEqual({})
        expect(storage.getItem(STORAGE_KEYS.mode)).toBe('"extreme"')
    })

    it('falls back to experience_mode and maps old sort values to release', () => {
        const storage = new MemoryStorage()
        storage.setItem('experience_mode', 'simple')
        storage.setItem('ck:sortBy', 'phase')
        expect(migrateLegacyStorage(storage)).toEqual({ mode: 'simple', order: 'release' })
    })

    it('never overwrites a loregeek:* value and ignores junk', () => {
        const storage = new MemoryStorage()
        storage.setItem(STORAGE_KEYS.mode, '"in_depth"')
        storage.setItem('ck:mode', 'extreme')
        storage.setItem('ck:sortBy', 'banana')
        expect(migrateLegacyStorage(storage)).toEqual({})
        expect(storage.getItem(STORAGE_KEYS.mode)).toBe('"in_depth"')
        expect(storage.getItem('ck:mode')).toBeNull()
    })
})
