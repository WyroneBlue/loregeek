import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import {
    evaluateBadges,
    evaluateRule,
    missingBadgeCodes,
    nextBadgeSlug,
    orderIndex,
    titlesForMode,
    watchedForRule,
    type BadgeContext,
} from '#shared/catalog'
import type { Badge } from '#shared/schemas'
import { friendProgress, progressGap, rankingNotice } from '#shared/social'
import { detectLevelUp, levelFromXp, optimisticXp, pendingXpDelta } from '#shared/xp'
import { badges, mcuTitles, multiverseTitles } from '~/data/catalog'
import { useBadgesStore } from '~/stores/badges'
import { useCatalogStore } from '~/stores/catalog'
import { useProfileStore, type ProfilePatch, type ProfileRemote, type ProfileRow } from '~/stores/profile'
import { useProgressStore, type ProgressRemote } from '~/stores/progress'
import { useSettingsStore } from '~/stores/settings'
import { connectAccount } from '~/utils/accountSession'
import { hereAnchorSlug, jumpInAt } from '~/utils/jumpIn'
import { notificationGroup, notificationTarget, notificationText, notificationTimeLabel, parseNotification, type AppNotification, type NotificationTextDeps } from '~/utils/notifications'
import { clearAccountStorage, STORAGE_KEYS, type ListableStorage } from '~/utils/storage'

/**
 * Phase 8: badges, notifications, friends, ranking, XP/level and the queued
 * review items (offline "Hier ben je" anchor, sign-out on a shared device).
 */

class MemoryStorage implements ListableStorage {
    data = new Map<string, string>()
    get length() {
        return this.data.size
    }

    key(index: number) {
        return [...this.data.keys()][index] ?? null
    }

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

const byCode = (code: string): Badge => {
    const badge = badges.find(entry => entry.code === code)
    if (!badge) throw new Error(`missing badge ${code}`)
    return badge
}
const ctx = (watched: Iterable<string> = [], recaps: Iterable<string> = [], eggs: Iterable<string> = []): BadgeContext => ({
    watched: new Set(watched),
    recapsRead: new Set(recaps),
    easterEggsFound: new Set(eggs),
})
const slugsOf = (code: string): string[] => {
    const rule = byCode(code).rule
    return 'slugs' in rule ? rule.slugs : []
}
const MAIN_STORY = titlesForMode(mcuTitles, 'in_depth').map(title => title.slug)

describe('badge rules (shared/catalog/badges.ts)', () => {
    it('there are 17 badges: 10 objects and 7 milestones', () => {
        expect(badges).toHaveLength(17)
        expect(badges.filter(b => b.category === 'artifact')).toHaveLength(10)
        expect(badges.filter(b => b.category === 'milestone')).toHaveLength(7)
    })

    it('Infinity Saga needs all 30 titles (Agent Carter included)', () => {
        const slugs = slugsOf('infinity_saga')
        expect(slugs).toHaveLength(30)
        expect(slugs).toContain('agent-carter')
        expect(evaluateRule(byCode('infinity_saga').rule, ctx(slugs.slice(0, 29)))).toEqual({ done: 29, total: 30, earned: false })
        expect(evaluateRule(byCode('infinity_saga').rule, ctx(slugs)).earned).toBe(true)
    })

    it('Multiverse needs titles from 3 universes outside Earth-616; Earth-616 titles never count', () => {
        const rule = byCode('multiverse').rule
        expect(evaluateRule(rule, ctx(MAIN_STORY)).done).toBe(0)
        // Three Fox titles are still one universe.
        expect(evaluateRule(rule, ctx(['x-men', 'logan-fox', 'deadpool-fox'])).done).toBe(1)
        expect(evaluateRule(rule, ctx(['x-men', 'spider-man-raimi'])).earned).toBe(false)
        expect(evaluateRule(rule, ctx(['x-men', 'spider-man-raimi', 'blade-1998']))).toEqual({ done: 3, total: 3, earned: true })
        // Every universe slug is a real multiverse title.
        const known = new Set(multiverseTitles.map(title => title.slug))
        if (rule.type !== 'universe_count') throw new Error('expected universe_count')
        for (const slug of Object.values(rule.universes).flat()) expect(known.has(slug), slug).toBe(true)
    })

    it('Kenner (lore_master) needs all 20 recap reads; watching does not count', () => {
        const recaps = slugsOf('lore_master')
        expect(recaps).toHaveLength(20)
        expect(evaluateRule(byCode('lore_master').rule, ctx(MAIN_STORY, recaps.slice(0, 19))).earned).toBe(false)
        expect(evaluateRule(byCode('lore_master').rule, ctx([], recaps))).toEqual({ done: 20, total: 20, earned: true })
    })

    it('Hoofdverhaal uit (completionist) needs all 73 main story titles; Halverwege needs 37 of them', () => {
        expect(slugsOf('completionist')).toEqual(MAIN_STORY)
        expect(MAIN_STORY).toHaveLength(73)
        expect(evaluateRule(byCode('completionist').rule, ctx(MAIN_STORY.slice(0, 72))).earned).toBe(false)
        expect(evaluateRule(byCode('completionist').rule, ctx(MAIN_STORY)).earned).toBe(true)
        expect(evaluateRule(byCode('half_way').rule, ctx(MAIN_STORY.slice(0, 36)))).toEqual({ done: 36, total: 37, earned: false })
        expect(evaluateRule(byCode('half_way').rule, ctx(MAIN_STORY.slice(36, 73))).earned).toBe(true)
    })

    it('Web-shooters needs the 4 MCU Spider-Man films including Brand New Day, not the animated series', () => {
        const slugs = slugsOf('web_shooters')
        expect(slugs).toEqual(['spider-man-homecoming', 'spider-man-far-from-home', 'spider-man-no-way-home', 'spider-man-brand-new-day'])
        expect(slugs).not.toContain('your-friendly-neighborhood-spider-man')
        expect(evaluateRule(byCode('web_shooters').rule, ctx(slugs.slice(0, 3))).earned).toBe(false)
        expect(evaluateRule(byCode('web_shooters').rule, ctx(slugs)).earned).toBe(true)
    })

    it('first_watch: any one watched title', () => {
        expect(evaluateRule(byCode('first_watch').rule, ctx()).earned).toBe(false)
        expect(evaluateRule(byCode('first_watch').rule, ctx(['blade-1998'])).earned).toBe(true)
    })

    it('badges are mode-independent: fixed lists, the same result whatever mode is active', () => {
        // Kernfilms (simple) has far fewer titles, yet the badge totals stay fixed.
        const simple = titlesForMode(mcuTitles, 'simple').map(title => title.slug)
        const evaluation = evaluateBadges(badges, ctx(simple))
        expect(evaluation.find(e => e.badge.code === 'completionist')).toMatchObject({ total: 73, earned: false })
        expect(evaluation.find(e => e.badge.code === 'half_way')?.total).toBe(37)
        expect(evaluation.find(e => e.badge.code === 'infinity_saga')?.total).toBe(30)
        // The context has no mode at all: same input, same output.
        expect(evaluateBadges(badges, ctx(simple))).toEqual(evaluation)
    })

    it('server award: only earned badges that are not held yet', () => {
        const context = ctx(['iron-man', 'the-incredible-hulk', 'iron-man-2', 'thor', 'captain-america-the-first-avenger', 'the-avengers'])
        expect(missingBadgeCodes(badges, context, new Set())).toEqual(['caps_shield', 'first_watch'])
        expect(missingBadgeCodes(badges, context, new Set(['first_watch']))).toEqual(['caps_shield'])
        expect(missingBadgeCodes(badges, context, new Set(['first_watch', 'caps_shield']))).toEqual([])
    })

    it('badge sheet is spoiler-safe: next title only for public sets, watched list never names unwatched titles', () => {
        const order = orderIndex(mcuTitles, 'release')
        const watched = ctx(['iron-man', 'the-incredible-hulk', 'iron-man-2'])
        expect(nextBadgeSlug(byCode('caps_shield'), watched, order)).toBe('thor')
        // Darkhold / Tesseract / Infinity Gauntlet would reveal where the object turns up.
        expect(nextBadgeSlug(byCode('darkhold'), ctx(), order)).toBeNull()
        expect(nextBadgeSlug(byCode('tesseract'), watched, order)).toBeNull()
        expect(nextBadgeSlug(byCode('infinity_gauntlet'), ctx(), order)).toBeNull()
        expect(watchedForRule(byCode('darkhold').rule, new Set(['wandavision']))).toEqual(['wandavision'])
        expect(watchedForRule(byCode('darkhold').rule, new Set())).toEqual([])
        // A skipped title is never suggested.
        expect(nextBadgeSlug(byCode('caps_shield'), { ...watched, skipped: new Set(['thor']) }, order)).toBe('captain-america-the-first-avenger')
    })
})

describe('badge celebrations: skip all', () => {
    beforeEach(() => setActivePinia(createPinia()))

    it('is offered after two dismissals, while more than one badge is left', () => {
        const store = useBadgesStore()
        store.celebrate = ['a', 'b', 'c', 'd']
        expect(store.canSkipAll).toBe(false)
        store.dismissCelebration()
        expect(store.canSkipAll).toBe(false)
        store.dismissCelebration()
        expect(store.canSkipAll).toBe(true)
        store.dismissCelebration()
        expect(store.celebrate).toEqual(['d'])
        expect(store.canSkipAll).toBe(false)
    })

    it('empties the queue, and the next run counts from zero', () => {
        const store = useBadgesStore()
        store.celebrate = ['a', 'b', 'c', 'd']
        store.dismissCelebration()
        store.dismissCelebration()
        store.skipCelebrations()
        expect(store.celebrate).toEqual([])
        store.celebrate = ['e', 'f', 'g']
        store.dismissCelebration()
        expect(store.canSkipAll).toBe(false)
        // Closing the queue one by one resets the count too.
        store.dismissCelebration()
        store.dismissCelebration()
        store.celebrate = ['h', 'i', 'j']
        store.dismissCelebration()
        expect(store.canSkipAll).toBe(false)
    })
})

describe('badge names and texts via i18n (seed is English)', () => {
    const load = (locale: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../../i18n/locales/${locale}/profile.json`), 'utf8'))
    for (const locale of ['en', 'nl']) {
        it(`${locale}: every badge has a name, a how-to and an earned line`, () => {
            const messages = load(locale)
            for (const badge of badges) {
                expect(messages.badgeNames[badge.code], `${locale} name ${badge.code}`).toBeTruthy()
                expect(messages.badges.howTo[badge.code], `${locale} howTo ${badge.code}`).toBeTruthy()
                expect(messages.badges.done[badge.code], `${locale} done ${badge.code}`).toBeTruthy()
            }
        })
    }

    it('nl names follow the build notes', () => {
        const names = load('nl').badgeNames
        expect(names.first_watch).toBe('Eerste titel')
        expect(names.watcher_found).toBe('De Watcher')
        expect(names.half_way).toBe('Halverwege')
        expect(names.lore_master).toBe('Kenner')
        expect(names.completionist).toBe('Hoofdverhaal uit')
    })

    it('hidden-set how-to texts never name the titles of the set', () => {
        const nl = load('nl').badges.howTo
        const en = load('en').badges.howTo
        for (const code of ['darkhold', 'tesseract', 'infinity_gauntlet']) {
            const titles = slugsOf(code).map(slug => mcuTitles.find(title => title.slug === slug)!.title)
            for (const title of titles) {
                expect(nl[code]).not.toContain(title)
                expect(en[code]).not.toContain(title)
            }
        }
    })
})

describe('notification text (utils/notifications.ts)', () => {
    const t = (key: string, values: Record<string, unknown> = {}, plural?: number) =>
        `${key.replace('social.notifications.text.', '')}${plural !== undefined ? `#${plural}` : ''}${JSON.stringify(values)}`
    const deps: NotificationTextDeps = {
        t,
        titleName: slug => mcuTitles.find(title => title.slug === slug)?.title ?? null,
        titleNameById: id => (id === 99 ? 'Avengers: Doomsday' : null),
        badgeName: code => `name:${code}`,
        personName: id => (id === 'u-mila' ? 'Mila' : null),
        currentXp: 700,
    }
    const make = (type: string, data: Record<string, unknown>, title: string | null = null): AppNotification =>
        parseNotification({ id: 1, type, data, read: false, created_at: '2026-11-26T10:00:00Z', ...({ title } as object) })!

    it('renders every type from type + data; a null title never matters', () => {
        expect(notificationText(make('new_release', { title_id: 99, slug: 'avengers-doomsday' }), deps)).toBe('newReleaseToday{"title":"Avengers: Doomsday"}')
        expect(notificationText(make('new_release', { title_id: 99 }), deps)).toBe('newReleaseToday{"title":"Avengers: Doomsday"}')
        expect(notificationText(make('new_release', { slug: 'avengers-doomsday', days_until: 23 }), deps)).toBe('newReleaseIn#23{"title":"Avengers: Doomsday","n":23}')
        expect(notificationText(make('new_release', {}), deps)).toBe('newReleaseUnknown{}')
        expect(notificationText(make('ticket_available', { slug: 'avengers-doomsday' }), deps)).toBe('tickets{"title":"Avengers: Doomsday"}')
        expect(notificationText(make('badge', { badge_code: 'watcher_found' }), deps)).toBe('badge{"badge":"name:watcher_found","xp":200}')
        // 700 XP = level 2: "Level 2 bereikt · nog 300 XP tot level 3" (PoPDJ).
        expect(notificationText(make('level_up', { level: 2, previous_level: 1 }), deps)).toBe('levelUpNext{"level":2,"xp":300,"next":3}')
        expect(notificationText(make('level_up', { level: 1 }), deps)).toBe('levelUp{"level":1}')
        expect(notificationText(make('friend', { kind: 'request', user_id: 'u-mila' }), deps)).toBe('friendRequest{"name":"Mila"}')
        expect(notificationText(make('friend', { kind: 'accepted', user_id: 'u-mila' }), deps)).toBe('friendAccepted{"name":"Mila"}')
        expect(notificationText(make('friend', { kind: 'request', user_id: 'u-gone' }), deps)).toBe('friendRequest{"name":"someone{}"}')
        expect(notificationText(make('plan_reminder', { plan_id: 3, target_slug: 'black-panther', local_date: '2026-11-26' }), deps)).toBe('planReminder{"title":"Black Panther"}')
        expect(notificationText(make('quiz', {}), deps)).toBe('quiz{}')
    })

    it('drops legacy types (streak) and keeps a null title row', () => {
        expect(parseNotification({ id: 2, type: 'streak', data: {}, read: false, created_at: null })).toBeNull()
        const row = parseNotification({ id: 3, type: 'badge', data: null, read: true, created_at: null })
        expect(row?.data).toEqual({})
        expect(notificationText(row!, deps)).toBe('badgeUnknown{"xp":200}')
    })

    it('targets, groups and time labels', () => {
        expect(notificationTarget(make('friend', { kind: 'request' }))).toBe('/friends')
        expect(notificationTarget(make('badge', { badge_code: 'mjolnir' }))).toBe('/profile/badges')
        expect(notificationTarget(make('ticket_available', { slug: 'thor' }))).toBe('/title/thor')
        const now = new Date(2026, 10, 26, 12, 0)
        expect(notificationGroup(new Date(2026, 10, 26, 8, 0).toISOString(), now)).toBe('today')
        expect(notificationGroup(new Date(2026, 10, 23, 8, 0).toISOString(), now)).toBe('week')
        expect(notificationGroup(new Date(2026, 10, 10, 8, 0).toISOString(), now)).toBe('earlier')
        const label = (at: Date) => notificationTimeLabel(at.toISOString(), now, 'nl', (key, values, plural) => `${key.split('.').pop()}${plural ?? ''}${values ? JSON.stringify(values) : ''}`)
        expect(label(new Date(2026, 10, 26, 11, 50))).toBe('minutes10{"n":10}')
        expect(label(new Date(2026, 10, 26, 9, 0))).toBe('hours3{"n":3}')
        expect(label(new Date(2026, 10, 25, 9, 0))).toBe('yesterday')
    })
})

describe('XP: optimistic delta and level-up detection', () => {
    it('pending watch changes add or remove 100 per film and 150 per series', () => {
        expect(pendingXpDelta([
            { from: 'open', to: 'watched', type: 'movie' },
            { from: undefined, to: 'watched', type: 'series' },
            { from: 'watched', to: 'open', type: 'movie' },
            { from: 'skipped', to: 'queued', type: 'series' },
            { from: 'watched', to: 'watched', type: 'series' },
        ])).toBe(100 + 150 - 100)
        expect(optimisticXp(50, -100)).toBe(0)
        expect(optimisticXp(400, 150)).toBe(550)
    })

    it('a level-up is detected only when the refetched level is higher', () => {
        expect(detectLevelUp(450, 550)).toBe(2)
        expect(detectLevelUp(550, 650)).toBeNull()
        expect(detectLevelUp(1000, 900)).toBeNull()
        expect(levelFromXp(0)).toBe(1)
    })

    it('progress store: sent changes stay unconfirmed until xp_total is refetched (no dip between send and refetch)', async () => {
        setActivePinia(createPinia())
        const storage = new MemoryStorage()
        const progress = useProgressStore()
        progress.hydrate(storage)
        let online = false
        const remote: ProgressRemote = {
            userId: 'u1',
            async fetchAll() {
                return [{ slug: 'iron-man', status: 'watched', updatedAt: '2026-11-01T00:00:00Z' }]
            },
            async save() {
                if (!online) throw new Error('offline')
            },
        }
        await progress.attachAccount(remote)
        progress.setStatus('thor', 'watched')
        progress.setStatus('iron-man', 'open')
        await Promise.resolve()
        expect(progress.unconfirmedChanges).toEqual(expect.arrayContaining([
            { slug: 'thor', from: 'open', to: 'watched' },
            { slug: 'iron-man', from: 'watched', to: 'open' },
        ]))
        // Watch and un-watch while offline: back where the server is, so no delta.
        progress.setStatus('thor', 'open')
        expect(progress.unconfirmedChanges.find(change => change.slug === 'thor')).toEqual({ slug: 'thor', from: 'open', to: 'open' })

        online = true
        progress.setStatus('thor', 'watched')
        await progress.flushPending()
        expect(progress.pendingCount).toBe(0)
        // Still counted until the refetch confirms it.
        const seq = progress.sentSeq
        expect(progress.unconfirmedChanges).toEqual(expect.arrayContaining([{ slug: 'thor', from: 'open', to: 'watched' }]))
        progress.confirmSent(seq)
        expect(progress.unconfirmedChanges).toEqual([])
    })
})

describe('friends: "22 van 73" in the friend\'s mode (display only)', () => {
    const inDepth = titlesForMode(mcuTitles, 'in_depth').map(title => title.slug)
    const simple = titlesForMode(mcuTitles, 'simple').map(title => title.slug)

    it('counts watched slugs inside the friend\'s own mode', () => {
        const watched = [...inDepth.slice(0, 22), 'x-men', 'agents-of-shield']
        expect(friendProgress(watched, 'in_depth', mcuTitles)).toEqual({ watched: 22, total: 73, mode: 'in_depth' })
        expect(friendProgress(watched, 'extreme', mcuTitles).total).toBe(98)
        const inSimple = friendProgress(watched, 'simple', mcuTitles)
        expect(inSimple.total).toBe(simple.length)
        expect(inSimple.watched).toBe(simple.filter(slug => watched.includes(slug)).length)
        // Unknown mode falls back to Hoofdverhaal.
        expect(friendProgress([], null, mcuTitles)).toEqual({ watched: 0, total: 73, mode: 'in_depth' })
    })

    it('the gap compares with your own titles in that same mode', () => {
        const friend = friendProgress(inDepth.slice(0, 58), 'in_depth', mcuTitles)
        expect(progressGap(friend, new Set(inDepth.slice(0, 3)), mcuTitles)).toBe(55)
        expect(progressGap(friendProgress(inDepth.slice(0, 2), 'in_depth', mcuTitles), new Set(inDepth.slice(0, 3)), mcuTitles)).toBe(-1)
    })
})

describe('ranking: "Iedereen" opt-in rule', () => {
    it('explains and links to the privacy switch only on "Iedereen" without opting in', () => {
        expect(rankingNotice('global', false)).toEqual({ optInExplanation: true, footerNote: false })
        expect(rankingNotice('global', true)).toEqual({ optInExplanation: false, footerNote: false })
        expect(rankingNotice('friends', false)).toEqual({ optInExplanation: false, footerNote: true })
        expect(rankingNotice('friends', true)).toEqual({ optInExplanation: false, footerNote: false })
    })
})

const USER = '00000000-0000-0000-0000-000000000008'

class FakeProfileRemote implements ProfileRemote {
    row: ProfileRow = { id: USER, experience_mode: 'in_depth', spoiler_mode: 'smart', here_title_id: null, username: 'sam', display_name: null }
    patches: ProfilePatch[] = []
    offline = false
    async fetch() {
        if (this.offline) throw new Error('offline')
        return this.row
    }

    async update(patch: ProfilePatch) {
        if (this.offline) throw new Error('offline')
        this.patches.push(patch)
        this.row = { ...this.row, ...patch }
    }

    async isUsernameAvailable() {
        return true
    }
}

class OfflineProgressRemote implements ProgressRemote {
    userId = USER
    offline = false
    async fetchAll() {
        if (this.offline) throw new Error('offline')
        return []
    }

    async save() {
        if (this.offline) throw new Error('offline')
    }
}

describe('offline "Hier ben je" anchor (review item)', () => {
    let storage: MemoryStorage

    function stores() {
        setActivePinia(createPinia())
        const settings = useSettingsStore()
        const progress = useProgressStore()
        const profile = useProfileStore()
        settings.hydrate(storage)
        progress.hydrate(storage)
        useCatalogStore().setTitleIds([{ id: 7, slug: 'thor' }, { id: 18, slug: 'black-panther' }])
        return { settings, progress, profile }
    }

    beforeEach(() => {
        storage = new MemoryStorage()
    })

    it('a jump-in made offline is kept locally, survives a reload and is sent on reconnect', async () => {
        const s = stores()
        const profileRemote = new FakeProfileRemote()
        const progressRemote = new OfflineProgressRemote()
        await connectAccount(s, { profile: profileRemote, progress: progressRemote }, { mergeGuest: false })

        profileRemote.offline = true
        progressRemote.offline = true
        await jumpInAt(s, 'black-panther')
        expect(hereAnchorSlug(s)).toBe('black-panther')
        expect(s.progress.herePending).toBe(true)
        expect(s.progress.pendingCount).toBe(1)
        expect(profileRemote.patches).toEqual([])
        const cached = JSON.parse(storage.getItem(STORAGE_KEYS.accountProgress(USER))!)
        expect(cached).toMatchObject({ here: 'black-panther', herePending: true })

        // Reload while still offline: the profile cannot be read, the cached anchor stays.
        const again = stores()
        await connectAccount(again, { profile: profileRemote, progress: progressRemote }, { mergeGuest: false })
        expect(again.profile.profile).toBeNull()
        expect(hereAnchorSlug(again)).toBe('black-panther')

        // Back online: the same flush that sends progress sends the anchor.
        profileRemote.offline = false
        progressRemote.offline = false
        await again.progress.flushPending()
        expect(profileRemote.patches).toContainEqual({ here_title_id: 18 })
        expect(again.progress.herePending).toBe(false)
        expect(again.progress.pendingCount).toBe(0)
    })

    it('the recap default reads the local anchor, so "Alleen gemist" works offline', async () => {
        const s = stores()
        const profileRemote = new FakeProfileRemote()
        profileRemote.offline = true
        const progressRemote = new OfflineProgressRemote()
        progressRemote.offline = true
        storage.setItem(STORAGE_KEYS.accountProgress(USER), JSON.stringify({ v: 1, entries: {}, here: 'thor' }))
        await connectAccount(s, { profile: profileRemote, progress: progressRemote }, { mergeGuest: false })
        expect(hereAnchorSlug(s)).toBe('thor')
    })

    it('a queued anchor is never overwritten by the (older) profile value', async () => {
        const s = stores()
        const profileRemote = new FakeProfileRemote()
        profileRemote.row.here_title_id = 7
        storage.setItem(STORAGE_KEYS.accountProgress(USER), JSON.stringify({ v: 1, entries: {}, here: 'black-panther', herePending: true }))
        await connectAccount(s, { profile: profileRemote, progress: new OfflineProgressRemote() }, { mergeGuest: false })
        expect(hereAnchorSlug(s)).toBe('black-panther')
        expect(profileRemote.patches).toContainEqual({ here_title_id: 18 })
    })
})

describe('sign-out on a shared device (utils/storage.ts clearAccountStorage)', () => {
    it('removes every loregeek:*:<uid> key and keeps the overlay, preferences and guest state', () => {
        const storage = new MemoryStorage()
        const keep = {
            [STORAGE_KEYS.catalogOverlay]: '{"v":1,"rows":[]}',
            [STORAGE_KEYS.locale]: '"nl"',
            [STORAGE_KEYS.reducedMotion]: 'true',
            [STORAGE_KEYS.spoilerFilter]: 'false',
            [STORAGE_KEYS.order]: '"story"',
            [STORAGE_KEYS.mode]: '"extreme"',
            [STORAGE_KEYS.progress]: '{"v":1,"entries":{"thor":{"status":"watched","at":"x"}}}',
            [STORAGE_KEYS.plan]: '{"v":1,"plan":null}',
            [STORAGE_KEYS.accountProgress('someone-else')]: '{}',
        }
        const remove = {
            [STORAGE_KEYS.accountProgress(USER)]: '{}',
            [STORAGE_KEYS.accountPlan(USER)]: '{}',
            [STORAGE_KEYS.accountBadges(USER)]: '{}',
            [`loregeek:future-cache:${USER}`]: '{}',
        }
        for (const [key, value] of Object.entries({ ...keep, ...remove })) storage.setItem(key, value)

        const removed = clearAccountStorage(storage, USER)

        expect(removed.sort()).toEqual(Object.keys(remove).sort())
        for (const key of Object.keys(remove)) expect(storage.getItem(key)).toBeNull()
        for (const [key, value] of Object.entries(keep)) expect(storage.getItem(key)).toBe(value)
        expect(clearAccountStorage(storage, null)).toEqual([])
    })
})
