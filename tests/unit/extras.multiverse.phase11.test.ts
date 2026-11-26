import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import {
    branchViews,
    computeProgress,
    EXTRA_CODES,
    extrasCounts,
    legacyToDiscoveries,
    locationLockPhase,
    mergeGuestDiscoveries,
    mergeServerDiscoveries,
    phaseNumber,
    recordDiscovery,
    shouldSnap,
    splitLocationTitles,
    STONE_CODES,
    summarizeBranches,
    titlesForMode,
    universeSummaries,
    type DiscoveryMap,
    type ExtraCode,
} from '#shared/catalog'
import { locations, mcuTitles, multiverseTitles, timelineBranches } from '~/data/catalog'
import { useExtrasStore, type ExtrasRemote } from '~/stores/extras'
import { useProfileStore, type ProfileRemote, type ProfileRow } from '~/stores/profile'
import { useProgressStore, type ProgressRemote } from '~/stores/progress'
import { useSettingsStore } from '~/stores/settings'
import { connectAccount, requestGuestMerge, takeGuestMergeRequest } from '~/utils/accountSession'
import { STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'

/** Phase 11: hidden extras (discovery store) and the multiverse rules. */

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

const USER = '00000000-0000-0000-0000-000000000011'
const nl = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../i18n/locales/nl/explore.json'), 'utf8'))

const phaseOf = (slug: string) => phaseNumber(mcuTitles.find(title => title.slug === slug)?.phase ?? null)
const allNames = [...mcuTitles, ...multiverseTitles].map(title => title.title)

describe('multiverse universes', () => {
    const summaries = universeSummaries(multiverseTitles)

    it('counts come from multiverse-titles.json: Fox 13, Sony 6, Raimi 3, Amazing 2, Blade 3', () => {
        expect(summaries.map(entry => [entry.code, entry.count])).toEqual([
            ['fox-verse', 13],
            ['sony-verse', 6],
            ['raimi-verse', 3],
            ['webb-verse', 2],
            ['blade-verse', 3],
        ])
    })

    it('year ranges match the frame', () => {
        const range = (code: string) => {
            const entry = summaries.find(item => item.code === code)
            return `${entry?.firstYear}-${entry?.lastYear}`
        }
        expect(range('fox-verse')).toBe('2000-2020')
        expect(range('sony-verse')).toBe('2018-2024')
        expect(range('raimi-verse')).toBe('2002-2007')
        expect(range('webb-verse')).toBe('2012-2014')
        expect(range('blade-verse')).toBe('1998-2004')
    })

    it('multiverse titles never count toward the main progress (40 / 61 / 68 stay)', () => {
        const statusOf = new Map(multiverseTitles.map(title => [title.slug, 'watched' as const]))
        const expected = { simple: 40, in_depth: 61, extreme: 68 } as const
        for (const mode of ['simple', 'in_depth', 'extreme'] as const) {
            const slugs = titlesForMode(mcuTitles, mode).map(title => title.slug)
            expect(slugs).toHaveLength(expected[mode])
            expect(computeProgress(slugs, statusOf)).toMatchObject({ watched: 0, total: expected[mode], percent: 0 })
        }
    })

    it('the progress store keeps multiverse ticks apart from the main counts', () => {
        setActivePinia(createPinia())
        const storage = new MemoryStorage()
        const progress = useProgressStore()
        progress.hydrate(storage)
        progress.setStatus('x-men', 'watched')
        const slugs = titlesForMode(mcuTitles, 'extreme').map(title => title.slug)
        expect(slugs).not.toContain('x-men')
        expect(computeProgress(slugs, progress.statusMap).watched).toBe(0)
    })
})

describe('timeline branches: unlock rule and locked copy', () => {
    it('nine branches; locked ones start with only a phase', () => {
        const summary = summarizeBranches(branchViews(timelineBranches, new Set(), phaseOf))
        expect(summary.total).toBe(9)
        expect(summary.unlockedCount).toBe(0)
        expect(summary.lockedShown.map(view => view.phase)).toEqual([3, 4, 4])
        expect(summary.lockedRest).toBe(6)
        expect(summary.lockedRestPhases).toEqual([4, 5])
    })

    it('locked views and their copy never carry a title or event name', () => {
        const views = branchViews(timelineBranches, new Set(), phaseOf)
        const copy = views.map(view => (view.phase === null ? nl.multiverse.branches.lockedOther : nl.multiverse.branches.lockedPhase.replace('{phase}', String(view.phase))))
        const text = JSON.stringify(views) + copy.join(' ')
        for (const branch of timelineBranches) {
            expect(text).not.toContain(branch.event_name)
            expect(text).not.toContain(branch.source_title_slug)
        }
        for (const name of allNames) expect(copy.join(' ')).not.toContain(name)
        for (const view of views) expect(Object.keys(view).sort()).toEqual(['id', 'phase', 'unlocked'])
        expect(copy[0]).toBe('Vrij na een titel in Fase 3')
    })

    it('watching the source title unlocks exactly that branch and names its event', () => {
        const views = branchViews(timelineBranches, new Set(['avengers-endgame']), phaseOf)
        const unlocked = views.filter(view => view.unlocked)
        expect(unlocked).toHaveLength(1)
        expect(unlocked[0]).toMatchObject({ name: 'Endgame Time Heist', sourceSlug: 'avengers-endgame' })
        expect(summarizeBranches(views).unlockedCount).toBe(1)
    })

    it('a branch from a multiverse title (Blade) unlocks by watching that title', () => {
        const views = branchViews(timelineBranches, new Set(['blade-1998']), phaseOf)
        expect(views.filter(view => view.unlocked).map(view => view.id)).toEqual(['blade-daywalker-origin'])
        expect(views.filter(view => !view.unlocked).every(view => view.id.startsWith('locked-'))).toBe(true)
    })
})

describe('location lock copy (no title name)', () => {
    it('gives only the phase of spoiler_after_slug', () => {
        const alfheim = locations.find(location => location.id === 'alfheim')
        if (!alfheim) throw new Error('alfheim missing')
        expect(locationLockPhase(alfheim, slug => mcuTitles.find(title => title.slug === slug)?.phase ?? null)).toBe(1)
        const copy = nl.location.hiddenMore.replace('{phase}', '1')
        expect(copy).toBe('Meer info komt vrij na een titel in Fase 1')
        expect(copy).not.toContain('Thor')
    })

    it('no spoiler slug or a title without a numbered phase gives null', () => {
        expect(locationLockPhase({ spoiler_after_slug: null }, () => 'Phase 1')).toBeNull()
        const hellsKitchen = locations.find(location => location.id === 'hells-kitchen')
        if (!hellsKitchen) throw new Error('hells-kitchen missing')
        expect(locationLockPhase(hellsKitchen, slug => mcuTitles.find(title => title.slug === slug)?.phase ?? null)).toBeNull()
    })

    it('every gated location resolves to a phase or the generic copy, never a name', () => {
        for (const location of locations.filter(item => item.spoiler_after_slug)) {
            const phase = locationLockPhase(location, slug => mcuTitles.find(title => title.slug === slug)?.phase ?? null)
            const copy = phase === null ? nl.location.hiddenMoreOther : nl.location.hiddenMore.replace('{phase}', String(phase))
            for (const name of allNames) expect(copy).not.toContain(name)
        }
    })
})

describe('discovery rules', () => {
    it('codes: six stones plus the_watcher, stan_lee and snap', () => {
        expect(STONE_CODES).toHaveLength(6)
        expect(EXTRA_CODES).toEqual([...STONE_CODES, 'the_watcher', 'stan_lee', 'snap'])
    })

    it('a repeat keeps the first date and adds one to the count', () => {
        const first = recordDiscovery({}, 'the_watcher', '2026-11-01T10:00:00Z')
        expect(first).toMatchObject({ first: true, map: { the_watcher: { foundAt: '2026-11-01T10:00:00Z', count: 1 } } })
        const again = recordDiscovery(first.map, 'the_watcher', '2026-11-05T10:00:00Z')
        expect(again.first).toBe(false)
        expect(again.map.the_watcher).toEqual({ foundAt: '2026-11-01T10:00:00Z', count: 2 })
    })

    it('extras counts and the snap trigger (sixth stone, once)', () => {
        let map: DiscoveryMap = {}
        for (const code of STONE_CODES.slice(0, 5)) map = recordDiscovery(map, code, 'a').map
        expect(extrasCounts(map)).toMatchObject({ stonesFound: 5, stonesTotal: 6, found: 5, total: 9, allStones: false })
        expect(shouldSnap(map)).toBe(false)
        map = recordDiscovery(map, 'soul_stone', 'b').map
        expect(extrasCounts(map).stonesFound).toBe(6)
        expect(shouldSnap(map)).toBe(true)
        map = recordDiscovery(map, 'snap', 'c').map
        expect(shouldSnap(map)).toBe(false)
        expect(extrasCounts(map)).toMatchObject({ found: 7, othersFound: 1, othersTotal: 3 })
    })

    it('guest merge: earliest date, counts add up; server rows win except unsent codes', () => {
        const merged = mergeGuestDiscoveries(
            { the_watcher: { foundAt: '2026-11-10T00:00:00Z', count: 2 } },
            { the_watcher: { foundAt: '2026-11-02T00:00:00Z', count: 1 }, space_stone: { foundAt: '2026-11-03T00:00:00Z', count: 1 } },
        )
        expect(merged.the_watcher).toEqual({ foundAt: '2026-11-02T00:00:00Z', count: 3 })
        expect(merged.space_stone?.count).toBe(1)
        const sync = mergeServerDiscoveries(
            { stan_lee: { foundAt: 'a', count: 4 } },
            { stan_lee: { foundAt: 'a', count: 5 }, snap: { foundAt: 'b', count: 1 } },
            new Set<ExtraCode>(['stan_lee']),
        )
        expect(sync.stan_lee?.count).toBe(5)
        expect(sync.snap).toBeUndefined()
    })

    it('converts the pre-rebuild state', () => {
        const map = legacyToDiscoveries({ discoveredEggs: ['the-watcher', 'stan-lee-cameo'], infinityStones: { space: true, mind: false } }, 'x')
        expect(Object.keys(map).sort()).toEqual(['space_stone', 'stan_lee', 'the_watcher'])
    })
})

describe('extras store', () => {
    let storage: MemoryStorage
    const NOW = () => '2026-11-26T12:00:00.000Z'

    class FakeExtrasRemote implements ExtrasRemote {
        userId = USER
        rows: DiscoveryMap = {}
        saves: Array<{ code: string, count: number, foundAt: string }> = []
        failing = false
        async fetchAll() {
            return this.rows
        }

        async save(code: ExtraCode, discovery: { foundAt: string, count: number }) {
            if (this.failing) throw new Error('offline')
            this.saves.push({ code, ...discovery })
        }
    }

    beforeEach(() => {
        storage = new MemoryStorage()
        setActivePinia(createPinia())
    })

    function fresh() {
        const extras = useExtrasStore()
        extras.hydrate(storage, NOW)
        return extras
    }

    it('guest: discoveries are stored on this device and the count goes up', async () => {
        const extras = fresh()
        expect((await extras.record('space_stone')).first).toBe(true)
        expect((await extras.record('space_stone')).first).toBe(false)
        expect(extras.discovery('space_stone')).toEqual({ foundAt: NOW(), count: 2 })
        const stored = JSON.parse(storage.getItem(STORAGE_KEYS.extras) ?? '{}')
        expect(stored.found.space_stone.count).toBe(2)
        // A new session reads the same state.
        setActivePinia(createPinia())
        expect(fresh().counts.stonesFound).toBe(1)
    })

    it('reads and removes the pre-rebuild guest state once', () => {
        storage.setItem(STORAGE_KEYS.legacyEasterEggs, JSON.stringify({ discoveredEggs: ['the-watcher'], infinityStones: {}, sessionWatchCount: 0 }))
        const extras = fresh()
        expect(extras.has('the_watcher')).toBe(true)
        expect(storage.getItem(STORAGE_KEYS.legacyEasterEggs)).toBeNull()
    })

    it('account: a discovery is upserted with its count and cached', async () => {
        const extras = fresh()
        const remote = new FakeExtrasRemote()
        await extras.attachAccount(remote)
        await extras.record('the_watcher')
        await extras.record('the_watcher')
        expect(remote.saves).toEqual([
            { code: 'the_watcher', foundAt: NOW(), count: 1 },
            { code: 'the_watcher', foundAt: NOW(), count: 2 },
        ])
        expect(extras.unsent).toEqual([])
        expect(extras.savedRevision).toBe(2)
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.accountExtras(USER)) ?? '{}').found.the_watcher.count).toBe(2)
    })

    it('account offline: the discovery stays unsent and is sent on the next attach', async () => {
        const extras = fresh()
        const remote = new FakeExtrasRemote()
        remote.failing = true
        await extras.attachAccount(remote)
        await extras.record('stan_lee')
        expect(extras.unsent).toEqual(['stan_lee'])
        const back = new FakeExtrasRemote()
        await extras.attachAccount(back)
        expect(back.saves).toEqual([{ code: 'stan_lee', foundAt: NOW(), count: 1 }])
        expect(extras.unsent).toEqual([])
    })

    it('signing in merges the guest discoveries through connectAccount (single path)', async () => {
        const settings = useSettingsStore()
        const progress = useProgressStore()
        const profile = useProfileStore()
        const extras = useExtrasStore()
        settings.hydrate(storage)
        progress.hydrate(storage)
        extras.hydrate(storage, NOW)
        await extras.record('space_stone')
        await extras.record('the_watcher')

        const profileRemote: ProfileRemote = {
            async fetch() {
                return { id: USER, experience_mode: 'extreme', spoiler_mode: 'smart', here_title_id: null, username: null, display_name: null } as ProfileRow
            },
            async update() {},
            async isUsernameAvailable() {
                return true
            },
        }
        const progressRemote: ProgressRemote = { userId: USER, async fetchAll() { return [] }, async save() {} }
        const remote = new FakeExtrasRemote()
        remote.rows = { the_watcher: { foundAt: '2026-11-20T00:00:00Z', count: 1 } }

        requestGuestMerge(storage)
        await connectAccount(
            { settings, profile, progress, extras },
            { profile: profileRemote, progress: progressRemote, extras: remote },
            { mergeGuest: takeGuestMergeRequest(storage) },
        )

        // Earliest date and summed count for the Watcher; the stone moved in.
        expect(extras.discovery('the_watcher')).toEqual({ foundAt: '2026-11-20T00:00:00Z', count: 2 })
        expect(extras.has('space_stone')).toBe(true)
        expect(remote.saves.map(save => save.code).sort()).toEqual(['space_stone', 'the_watcher'])
        // The guest copy is gone.
        expect(storage.getItem(STORAGE_KEYS.extras)).toBeNull()
    })

    it('a restored session does not merge guest discoveries', async () => {
        const extras = fresh()
        await extras.record('space_stone')
        const remote = new FakeExtrasRemote()
        await extras.attachAccount(remote, { mergeGuest: false })
        expect(extras.has('space_stone')).toBe(false)
        expect(remote.saves).toEqual([])
        // Signing out brings the guest copy back.
        extras.detachAccount()
        expect(extras.has('space_stone')).toBe(true)
    })
})

describe('location title list (no later titles by name)', () => {
    const asgard = locations.find(location => location.id === 'asgard')
    const titles = (asgard?.title_slugs ?? []).map(slug => mcuTitles.find(title => title.slug === slug)).filter((title): title is NonNullable<typeof title> => Boolean(title))

    it('a guest with the filter on sees watched titles and the next-up title; the rest is a count', () => {
        expect(titles.length).toBe(7)
        const none = splitLocationTitles(titles, { watched: new Set(), spoilerFilterOn: true, hereSlug: null })
        expect(none).toEqual({ visible: [], hidden: 7 })
        const some = splitLocationTitles(titles, { watched: new Set([titles[0]!.slug]), spoilerFilterOn: true, hereSlug: titles[2]!.slug })
        expect(some.visible.map(title => title.slug)).toEqual([titles[0]!.slug, titles[2]!.slug])
        expect(some.hidden).toBe(5)
    })

    it('with the spoiler filter off everything is listed', () => {
        expect(splitLocationTitles(titles, { watched: new Set(), spoilerFilterOn: false, hereSlug: null })).toMatchObject({ hidden: 0 })
    })

    it('the plural copy names no title', () => {
        expect(nl.location.laterTitles).toBe('+{n} latere titel | +{n} latere titels')
    })
})
