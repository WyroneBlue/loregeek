import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    buildPrerequisiteIndex,
    defaultRecapLevel,
    finishDate,
    orderIndex,
    planChain,
    planProgress,
    scheduleSlots,
    selectHereSlug,
    sortTitles,
    spreadWeekdays,
    weekStrip,
} from '#shared/catalog'
import { contextSummaries, mcuTitles } from '~/data/catalog'
import { useCatalogStore } from '~/stores/catalog'
import { useProfileStore, type ProfilePatch, type ProfileRemote, type ProfileRow } from '~/stores/profile'
import { useProgressStore, type ProgressRemote } from '~/stores/progress'
import { useSettingsStore } from '~/stores/settings'
import { useWatchPlanStore, type WatchPlan, type WatchPlanDraft, type WatchPlanRemote } from '~/stores/watchPlan'
import { connectAccount, requestGuestMerge, takeGuestMergeRequest } from '~/utils/accountSession'
import { hereAnchorSlug, jumpInAt } from '~/utils/jumpIn'
import { STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'

/**
 * Phase 6: watch plan ("Kijkplan") and "Direct instappen".
 */

const index = buildPrerequisiteIndex(contextSummaries)
const order = orderIndex(mcuTitles, 'release')
const released = sortTitles(mcuTitles, 'release')

const BLACK_PANTHER_CHAIN = [
    'captain-america-civil-war',
    'avengers-age-of-ultron',
    'captain-america-the-winter-soldier',
    'ant-man',
    'the-avengers',
    'iron-man',
    'captain-america-the-first-avenger',
    'thor',
]

/** Local dates; 25 November 2026 is a Wednesday. */
const day = (d: number, m = 11) => new Date(2026, m - 1, d)
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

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

const USER = '00000000-0000-0000-0000-000000000006'

class FakeProgressRemote implements ProgressRemote {
    userId = USER
    async fetchAll() {
        return []
    }

    async save() {}
}

class FakeProfileRemote implements ProfileRemote {
    row: ProfileRow = { id: USER, experience_mode: 'in_depth', spoiler_mode: 'smart', here_title_id: null, username: 'sam', display_name: null }
    patches: ProfilePatch[] = []
    async fetch() {
        return this.row
    }

    async update(patch: ProfilePatch) {
        this.patches.push(patch)
        this.row = { ...this.row, ...patch }
    }

    async isUsernameAvailable() {
        return true
    }
}

class FakeWatchPlanRemote implements WatchPlanRemote {
    userId = USER
    active: WatchPlan | null = null
    replaced: WatchPlan[] = []
    statuses: Array<{ id: number, status: string }> = []
    nextId = 100
    async fetchActive() {
        return this.active
    }

    async replace(plan: WatchPlan) {
        this.replaced.push(plan)
        this.active = { ...plan, id: this.nextId++ }
        return this.active
    }

    async setStatus(id: number, status: string) {
        this.statuses.push({ id, status })
        if (this.active?.id === id) this.active = null
    }
}

const DRAFT: WatchPlanDraft = {
    targetSlug: 'black-panther',
    scope: 'all',
    perWeek: 3,
    reminderDays: [1, 3, 5],
    reminderTime: '20:00',
    timezone: 'Europe/Amsterdam',
}

let storage: MemoryStorage

function stores() {
    setActivePinia(createPinia())
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const profile = useProfileStore()
    const watchPlan = useWatchPlanStore()
    settings.hydrate(storage)
    progress.hydrate(storage)
    watchPlan.hydrate(storage)
    return { settings, progress, profile, watchPlan }
}

beforeEach(() => {
    storage = new MemoryStorage()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('plan chain', () => {
    it('Black Panther needs 8 titles (recursive chain)', () => {
        const chain = planChain('black-panther', index, 'all')
        expect(chain).toHaveLength(8)
        expect([...chain].sort()).toEqual([...BLACK_PANTHER_CHAIN].sort())
    })

    it('with Iron Man watched: 7 titles + the goal, in release order', () => {
        const chain = planChain('black-panther', index, 'all', { watched: new Set(['iron-man']), order })
        expect(chain).toEqual([
            'thor',
            'captain-america-the-first-avenger',
            'the-avengers',
            'captain-america-the-winter-soldier',
            'avengers-age-of-ultron',
            'ant-man',
            'captain-america-civil-war',
        ])
        expect(chain).not.toContain('black-panther')
    })

    it('"Alleen de directe" is the first level only', () => {
        expect(planChain('black-panther', index, 'direct')).toEqual(['captain-america-civil-war'])
        expect(planChain('black-panther', index, 'direct', { watched: new Set(['captain-america-civil-war']) })).toEqual([])
        expect(planChain('captain-america-civil-war', index, 'direct', { order })).toEqual(['avengers-age-of-ultron', 'ant-man', 'captain-america-the-winter-soldier'].sort((a, b) => order.get(a)! - order.get(b)!))
    })
})

describe('finish date from tempo and days', () => {
    it('spreads the tempo over the week by default (3 -> Mon/Wed/Fri)', () => {
        expect(spreadWeekdays(3)).toEqual([1, 3, 5])
        expect(spreadWeekdays(2)).toEqual([1, 4])
        expect(spreadWeekdays(1)).toEqual([1])
        expect(spreadWeekdays(10)).toEqual([1, 2, 3, 4, 5, 6, 7])
    })

    it('3 a week on Mon/Wed/Fri from Wednesday 25 November: 8 titles done on Friday 11 December', () => {
        const slots = scheduleSlots({ count: 8, perWeek: 3, days: [1, 3, 5], start: day(25) })
        expect(slots.map(iso)).toEqual(['2026-11-25', '2026-11-27', '2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09', '2026-12-11'])
        expect(iso(finishDate({ count: 8, perWeek: 3, days: [1, 3, 5], start: day(25) }))).toBe('2026-12-11')
    })

    it('starting on a day without a slot (Thursday 26 November) moves everything one slot later', () => {
        expect(iso(finishDate({ count: 8, perWeek: 3, days: [1, 3, 5], start: day(26) }))).toBe('2026-12-14')
        // Without chosen days the tempo is spread the same way.
        expect(iso(finishDate({ count: 8, perWeek: 3, days: [], start: day(26) }))).toBe('2026-12-14')
    })

    it('a faster tempo puts more titles on a day, never more than the tempo per week', () => {
        const slots = scheduleSlots({ count: 8, perWeek: 6, days: [1, 3, 5], start: day(30) })
        expect(slots.map(iso)).toEqual(['2026-11-30', '2026-11-30', '2026-12-02', '2026-12-02', '2026-12-04', '2026-12-04', '2026-12-07', '2026-12-07'])
        const weekOne = scheduleSlots({ count: 20, perWeek: 4, days: [1, 2, 3, 4, 5, 6, 7], start: day(30) }).filter(slot => slot < day(7, 12))
        expect(weekOne).toHaveLength(4)
    })
})

describe('plan progress and completion', () => {
    it('items are fixed at creation: earlier watched titles leave, later ones count as done', () => {
        const items = BLACK_PANTHER_CHAIN.filter(slug => slug !== 'iron-man')
        const state = planProgress(items, 'black-panther', slug => (slug === 'thor' ? 'watched' : undefined))
        expect(state.total).toBe(8)
        expect(state.done).toBe(1)
        expect(state.nextSlug).toBe(items.find(slug => slug !== 'thor'))
        expect(state.complete).toBe(false)
    })

    it('completes once every title and the goal are watched; home returns to normal', async () => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
        const s = stores()
        s.progress.setStatus('iron-man', 'watched')

        vi.setSystemTime(new Date('2026-11-25T10:00:00Z'))
        await s.watchPlan.create(DRAFT)
        let view = s.watchPlan.viewAt(day(25))!
        expect(view.items).toHaveLength(7)
        expect(view.items).not.toContain('iron-man')
        expect(view.total).toBe(8)
        expect(view.nextSlug).toBe('thor')
        expect(view.position).toBe(1)
        expect(iso(view.finish)).toBe('2026-12-11')

        // Week strip (OtqhL): today Wednesday filled, Friday planned, Monday was before the plan.
        expect(weekStrip(view.slots, day(25)).map(entry => entry.state)).toEqual(['none', 'none', 'today', 'none', 'planned', 'none', 'none'])

        vi.setSystemTime(new Date('2026-11-25T21:00:00Z'))
        s.progress.setStatus('thor', 'watched')
        view = s.watchPlan.viewAt(day(25))!
        expect(view.position).toBe(2)
        expect(view.items).toContain('thor')

        for (const slug of view.items) s.progress.setStatus(slug, 'watched')
        expect(await s.watchPlan.checkCompletion(day(25))).toBeNull()
        expect(s.watchPlan.viewAt(day(25))?.nextSlug).toBe('black-panther')

        s.progress.setStatus('black-panther', 'watched')
        const completed = await s.watchPlan.checkCompletion(day(25))
        expect(completed?.status).toBe('completed')
        expect(s.watchPlan.plan).toBeNull()
        expect(s.watchPlan.viewAt(day(25))).toBeNull()
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.plan)!).plan).toBeNull()
    })

    it('a guest plan survives a reload (loregeek:plan)', async () => {
        const first = stores()
        await first.watchPlan.create({ ...DRAFT, scope: 'direct' })
        const second = stores()
        expect(second.watchPlan.plan?.targetSlug).toBe('black-panther')
        expect(second.watchPlan.plan?.scope).toBe('direct')
        expect(second.watchPlan.viewAt(day(25))?.items).toEqual(['captain-america-civil-war'])
    })
})

describe('direct jump-in', () => {
    it('guest: "Hier ben je" moves to the target, earlier titles stay open (not skipped), recap opens on "Alleen gemist"', async () => {
        const s = stores()
        s.progress.setStatus('iron-man', 'watched')
        const before = JSON.stringify(s.progress.entries)

        const undo = await jumpInAt(s, 'black-panther')

        expect(s.settings.jumpInTarget).toBe('black-panther')
        expect(storage.getItem(STORAGE_KEYS.jumpInTarget)).toBe('"black-panther"')
        const anchor = hereAnchorSlug(s)
        expect(anchor).toBe('black-panther')
        expect(selectHereSlug(released, s.progress.watchStatusOf, anchor)).toBe('black-panther')
        // Nothing was marked skipped; Thor etc. stay open.
        expect(JSON.stringify(s.progress.entries)).toBe(before)
        expect(s.progress.statusOf('thor')).toBe('open')
        expect(Object.values(s.progress.entries).some(entry => entry.status === 'skipped')).toBe(false)
        // Recap default: "Alleen gemist" only for the jump-in target.
        expect(defaultRecapLevel({ slug: 'black-panther', jumpInTarget: s.settings.jumpInTarget, anchorSlug: anchor })).toBe('missed')
        expect(defaultRecapLevel({ slug: 'thor', jumpInTarget: s.settings.jumpInTarget, anchorSlug: anchor })).toBe('for_me')
        expect(defaultRecapLevel({ slug: 'captain-america-civil-war', jumpInTarget: s.settings.jumpInTarget, anchorSlug: anchor })).toBe('for_me')

        await undo()
        expect(s.settings.jumpInTarget).toBeNull()
        expect(selectHereSlug(released, s.progress.watchStatusOf, hereAnchorSlug(s))).toBe('the-incredible-hulk')
    })

    it('signed in: writes profiles.here_title_id; undo restores the previous anchor', async () => {
        const s = stores()
        useCatalogStore().setTitleIds([{ id: 7, slug: 'thor' }, { id: 18, slug: 'black-panther' }])
        const profileRemote = new FakeProfileRemote()
        profileRemote.row.here_title_id = 7
        await connectAccount(s, { profile: profileRemote, progress: new FakeProgressRemote() }, { mergeGuest: false })
        expect(hereAnchorSlug(s)).toBe('thor')

        const undo = await jumpInAt(s, 'black-panther')
        expect(profileRemote.patches).toContainEqual({ here_title_id: 18 })
        expect(hereAnchorSlug(s)).toBe('black-panther')
        expect(s.settings.jumpInTarget).toBe('black-panther')

        await undo()
        expect(profileRemote.patches.at(-1)).toEqual({ here_title_id: 7 })
        expect(hereAnchorSlug(s)).toBe('thor')
    })
})

describe('guest plan merge on login (connectAccount)', () => {
    it('after login the guest plan becomes the account plan and the guest copy is cleared', async () => {
        const s = stores()
        await s.watchPlan.create(DRAFT)
        const remote = new FakeWatchPlanRemote()

        requestGuestMerge(storage)
        await connectAccount(s, { profile: new FakeProfileRemote(), progress: new FakeProgressRemote(), watchPlan: remote }, { mergeGuest: takeGuestMergeRequest(storage) })

        expect(remote.replaced).toHaveLength(1)
        expect(remote.replaced[0]).toMatchObject({ targetSlug: 'black-panther', perWeek: 3, reminderDays: [1, 3, 5], status: 'active' })
        expect(s.watchPlan.plan?.id).toBe(100)
        expect(s.watchPlan.pending).toBe(false)
        expect(storage.getItem(STORAGE_KEYS.plan)).toBeNull()
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.accountPlan(USER))!).plan.targetSlug).toBe('black-panther')
    })

    it('a newer account plan wins over an older guest plan; a restored session never merges', async () => {
        const s = stores()
        await s.watchPlan.create(DRAFT, new Date('2026-11-01T10:00:00Z'))
        const remote = new FakeWatchPlanRemote()
        remote.active = { ...DRAFT, targetSlug: 'avengers-doomsday', id: 5, status: 'active', createdAt: '2026-11-20T10:00:00Z' }

        requestGuestMerge(storage)
        await connectAccount(s, { profile: new FakeProfileRemote(), progress: new FakeProgressRemote(), watchPlan: remote }, { mergeGuest: takeGuestMergeRequest(storage) })
        expect(remote.replaced).toEqual([])
        expect(s.watchPlan.plan?.targetSlug).toBe('avengers-doomsday')

        // Restored session: the guest plan stays on the device, the account plan is shown.
        const t = stores()
        await t.watchPlan.create(DRAFT)
        const remote2 = new FakeWatchPlanRemote()
        await connectAccount(t, { profile: new FakeProfileRemote(), progress: new FakeProgressRemote(), watchPlan: remote2 }, { mergeGuest: false })
        expect(remote2.replaced).toEqual([])
        expect(t.watchPlan.plan).toBeNull()
        expect(storage.getItem(STORAGE_KEYS.plan)).not.toBeNull()
    })

    it('signed in: a new plan cancels the old one; stopping and completing update the row', async () => {
        const s = stores()
        const remote = new FakeWatchPlanRemote()
        await connectAccount(s, { profile: new FakeProfileRemote(), progress: new FakeProgressRemote(), watchPlan: remote }, { mergeGuest: false })
        await s.watchPlan.create(DRAFT)
        await s.watchPlan.create({ ...DRAFT, targetSlug: 'avengers-doomsday' })
        expect(remote.replaced.map(plan => plan.targetSlug)).toEqual(['black-panther', 'avengers-doomsday'])
        expect(s.watchPlan.plan?.id).toBe(101)

        const stopped = await s.watchPlan.cancel()
        expect(remote.statuses).toEqual([{ id: 101, status: 'cancelled' }])
        await s.watchPlan.restore(stopped!)
        expect(s.watchPlan.plan?.targetSlug).toBe('avengers-doomsday')
        expect(s.watchPlan.plan?.id).toBe(102)
    })
})
