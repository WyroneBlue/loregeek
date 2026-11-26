import { describe, expect, it } from 'vitest'
import { sortTitles, titlesForMode, type WatchStatus } from '#shared/catalog'
import { mcuTitles } from '~/data/catalog'
import { resolvePlatform } from '~/plugins/native/platform'
import { NOT_INSTALLED, type SpoilerGuardStatus } from '~/plugins/native/spoilerGuard'
import { canSync, normalizeDownloadUrl, phoneProtectionState } from '~/utils/phoneProtection'
import { inQuietHours, reminderSchedule, zonedTimeToUtc, type ReminderPrefs } from '~/utils/planReminders'
import {
    acceptedIds,
    applyAccepted,
    batches,
    blockExpiry,
    DEFAULT_PHONE_PROTECTION,
    desiredTitles,
    isAutoCandidate,
    parsePhoneProtection,
    planSync,
    titleHash,
    titleKeywords,
    type PhoneProtectionPrefs,
    type SyncedTitles,
} from '~/utils/spoilerGuardSync'
import { buildWidgetPayload, WIDGET_PAYLOAD_KEYS } from '~/utils/widgetPayload'

/**
 * Phase 13: Android (SpoilerGuard integration, widget payload, plan reminders).
 * Everything here is pure; the device check is manual.
 */

const TODAY = new Date(2026, 10, 26) // 26 Nov 2026, Doomsday comes out 18 Dec 2026.
const byslug = new Map(mcuTitles.map(title => [title.slug, title]))
const lookup = (slug: string) => byslug.get(slug)
const inDepth = titlesForMode(mcuTitles, 'in_depth')

const ACTIVE: SpoilerGuardStatus = { installed: true, supported: true, serviceEnabled: true, authorized: true, version: '1.1', protocolVersion: 1 }

function prefs(patch: Partial<PhoneProtectionPrefs> = {}): PhoneProtectionPrefs {
    return { ...DEFAULT_PHONE_PROTECTION, blocked: {}, excluded: [], ...patch }
}

function statusFrom(map: Record<string, WatchStatus>) {
    return (slug: string) => map[slug]
}

describe('platform gating', () => {
    it('web and iOS hide every SpoilerGuard surface, whatever the status', () => {
        for (const platform of ['web', 'ios'] as const) {
            expect(phoneProtectionState(platform, null)).toBe('hidden')
            expect(phoneProtectionState(platform, ACTIVE)).toBe('hidden')
            expect(canSync(phoneProtectionState(platform, ACTIVE))).toBe(false)
        }
    })

    it('resolves unknown Capacitor platforms to web; the stub override wins', () => {
        expect(resolvePlatform('web')).toBe('web')
        expect(resolvePlatform('electron')).toBe('web')
        expect(resolvePlatform('android')).toBe('android')
        expect(resolvePlatform('web', 'android')).toBe('android')
        expect(resolvePlatform('android', null)).toBe('android')
    })

    it('maps the Android status to the three frames (plus outdated and revoked)', () => {
        expect(phoneProtectionState('android', null)).toBe('loading')
        expect(phoneProtectionState('android', NOT_INSTALLED)).toBe('not-installed')
        expect(phoneProtectionState('android', { ...ACTIVE, supported: false, protocolVersion: null })).toBe('outdated')
        expect(phoneProtectionState('android', { ...ACTIVE, authorized: false })).toBe('revoked')
        expect(phoneProtectionState('android', { ...ACTIVE, serviceEnabled: false })).toBe('service-off')
        expect(phoneProtectionState('android', ACTIVE)).toBe('active')
    })

    it('only syncs while SpoilerGuard can store titles', () => {
        expect(canSync('active')).toBe(true)
        expect(canSync('service-off')).toBe(true)
        expect(canSync('not-installed')).toBe(false)
        expect(canSync('outdated')).toBe(false)
        expect(canSync('revoked')).toBe(false)
    })
})

describe('download url (app_config.spoilerguard_download_url)', () => {
    it('empty, missing or invalid means "Nog niet openbaar beschikbaar"', () => {
        expect(normalizeDownloadUrl('')).toBeNull()
        expect(normalizeDownloadUrl('   ')).toBeNull()
        expect(normalizeDownloadUrl(null)).toBeNull()
        expect(normalizeDownloadUrl(undefined)).toBeNull()
        expect(normalizeDownloadUrl(42)).toBeNull()
        expect(normalizeDownloadUrl('not a url')).toBeNull()
        expect(normalizeDownloadUrl('javascript:alert(1)')).toBeNull()
    })

    it('keeps http(s) links', () => {
        expect(normalizeDownloadUrl(' https://example.com/spoilerguard.apk ')).toBe('https://example.com/spoilerguard.apk')
    })
})

describe('SpoilerGuard keywords and dates', () => {
    it('uses title, short name, characters and teams, deduplicated', () => {
        const doomsday = lookup('avengers-doomsday')!
        expect(titleKeywords(doomsday)).toEqual(['Avengers: Doomsday', 'Doomsday', 'Doctor Doom', 'Avengers'])
        const ragnarok = lookup('thor-ragnarok')!
        const words = titleKeywords(ragnarok)
        expect(words).toContain('Bruce Banner')
        expect(words).toContain('Hulk')
        expect(words.filter(word => word.toLowerCase() === 'thor')).toHaveLength(1)
    })

    it('expires 28 days after release, or after the blocking day when that is later', () => {
        expect(blockExpiry('2026-12-18', null)).toEqual(new Date(2027, 0, 15)) // ga4Vw "Uiterlijk 15 januari 2027"
        expect(blockExpiry('2026-12-18', new Date(2026, 10, 26, 15))).toEqual(new Date(2027, 0, 15))
        expect(blockExpiry('2011-05-06', new Date(2026, 10, 26, 15))).toEqual(new Date(2026, 11, 24))
    })

    it('auto-blocks titles that are not out yet or came out in the last 28 days', () => {
        expect(isAutoCandidate({ release_date: '2026-12-18', release_status: 'upcoming' }, TODAY)).toBe(true)
        expect(isAutoCandidate({ release_date: '2026-11-10', release_status: 'released' }, TODAY)).toBe(true)
        expect(isAutoCandidate({ release_date: '2026-10-01', release_status: 'released' }, TODAY)).toBe(false)
    })
})

describe('SpoilerGuard sync batching', () => {
    it('auto mode sends the upcoming titles of the active mode, nothing else', () => {
        const desired = desiredTitles({ modeTitles: inDepth, lookup, prefs: prefs({ autoReleases: true }), watchStatusOf: () => undefined, today: TODAY })
        expect([...desired.keys()]).toEqual(['avengers-doomsday', 'avengers-secret-wars'])
        const doomsday = desired.get('avengers-doomsday')!
        expect(doomsday).toMatchObject({ id: 'avengers-doomsday', name: 'Avengers: Doomsday', type: 'movie', watched: false, deepLink: 'loregeek://title/avengers-doomsday' })
        expect(doomsday.expiresAt).toBe(new Date(2027, 0, 15).getTime())
    })

    it('without auto mode only explicitly blocked titles go out; excluded auto titles stay out', () => {
        const blocked = { 'thor': { at: TODAY.toISOString(), disabledKeywords: ['Odin', 'not-a-keyword'] } }
        const manual = desiredTitles({ modeTitles: inDepth, lookup, prefs: prefs({ blocked }), watchStatusOf: () => undefined, today: TODAY })
        expect([...manual.keys()]).toEqual(['thor'])
        expect(manual.get('thor')!.disabledKeywords).toEqual(['Odin'])

        const excluded = desiredTitles({ modeTitles: inDepth, lookup, prefs: prefs({ autoReleases: true, excluded: ['avengers-secret-wars'] }), watchStatusOf: () => undefined, today: TODAY })
        expect([...excluded.keys()]).toEqual(['avengers-doomsday'])
    })

    it('first sync upserts everything unwatched; a tick then sends only setWatched', () => {
        const blocked = { 'thor': { at: TODAY.toISOString(), disabledKeywords: [] } }
        const input = { modeTitles: inDepth, lookup, prefs: prefs({ autoReleases: true, blocked }), today: TODAY }
        const first = planSync(desiredTitles({ ...input, watchStatusOf: () => undefined }), {})
        expect(first.upserts.map(title => title.id)).toEqual(['avengers-doomsday', 'avengers-secret-wars', 'thor'])
        expect(first.watched).toEqual([])
        expect(first.removes).toEqual([])

        const all = (ids: string[]) => new Set(ids)
        const synced = applyAccepted({}, first, { upserts: all(first.upserts.map(t => t.id)), watched: all([]), removes: all([]) })

        const afterTick = planSync(desiredTitles({ ...input, watchStatusOf: statusFrom({ thor: 'watched' }), watchedAt: () => '2026-11-26T20:00:00.000Z' }), synced)
        expect(afterTick.upserts).toEqual([])
        expect(afterTick.removes).toEqual([])
        expect(afterTick.watched).toEqual([{ id: 'thor', watched: true, watchedAt: Date.parse('2026-11-26T20:00:00.000Z') }])
    })

    it('with "Stoppen als ik iets als gezien markeer" off, a tick sends nothing', () => {
        const blocked = { 'thor': { at: TODAY.toISOString(), disabledKeywords: [] } }
        const input = { modeTitles: inDepth, lookup, prefs: prefs({ blocked, stopOnWatched: false }), today: TODAY }
        const desired = desiredTitles({ ...input, watchStatusOf: () => undefined })
        const synced: SyncedTitles = { thor: { hash: titleHash(desired.get('thor')!), watched: false } }
        const ops = planSync(desiredTitles({ ...input, watchStatusOf: statusFrom({ thor: 'watched' }) }), synced)
        expect(ops).toEqual({ upserts: [], watched: [], removes: [] })
    })

    it('never uploads a title that is already watched; removes what dropped out; re-upserts changed keywords', () => {
        const blocked = { 'thor': { at: TODAY.toISOString(), disabledKeywords: [] }, 'iron-man': { at: TODAY.toISOString(), disabledKeywords: [] } }
        const desired = desiredTitles({ modeTitles: inDepth, lookup, prefs: prefs({ blocked }), watchStatusOf: statusFrom({ 'iron-man': 'watched' }), today: TODAY })
        const synced: SyncedTitles = {
            'thor': { hash: 'old', watched: false },
            'avengers-doomsday': { hash: 'x', watched: false },
        }
        const ops = planSync(desired, synced)
        expect(ops.upserts.map(title => title.id)).toEqual(['thor'])
        expect(ops.removes).toEqual(['avengers-doomsday'])
        expect(ops.watched).toEqual([])
    })

    it('batches at most 100 per call and only records what SpoilerGuard accepted', () => {
        const ids = Array.from({ length: 230 }, (_, i) => `t-${i}`)
        expect(batches(ids).map(batch => batch.length)).toEqual([100, 100, 30])
        expect(batches([])).toEqual([])

        expect([...acceptedIds(['a', 'b'], true, [{ id: 'a', ok: true }, { id: 'b', ok: false, error: 'invalid_argument' }])]).toEqual(['a'])
        expect([...acceptedIds(['a', 'b'], true, undefined)]).toEqual(['a', 'b'])
        expect([...acceptedIds(['a', 'b'], false, undefined)]).toEqual([])

        const desired = desiredTitles({ modeTitles: inDepth, lookup, prefs: prefs({ autoReleases: true }), watchStatusOf: () => undefined, today: TODAY })
        const ops = planSync(desired, { gone: { hash: 'h', watched: false } })
        const next = applyAccepted({ gone: { hash: 'h', watched: false } }, ops, {
            upserts: new Set(['avengers-doomsday']),
            watched: new Set(),
            removes: new Set(),
        })
        expect(Object.keys(next).sort()).toEqual(['avengers-doomsday', 'gone'])
    })

    it('stored prefs are validated', () => {
        expect(parsePhoneProtection(null)).toEqual(DEFAULT_PHONE_PROTECTION)
        expect(parsePhoneProtection({ autoReleases: true, stopOnWatched: false, blocked: { thor: { at: 'x', disabledKeywords: ['Loki', 3] }, bad: 1 }, excluded: ['a', 2] }))
            .toEqual({ autoReleases: true, stopOnWatched: false, blocked: { thor: { at: 'x', disabledKeywords: ['Loki'] } }, excluded: ['a'] })
    })
})

describe('widget payload', () => {
    const ordered = sortTitles(inDepth, 'release')
    const t = (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key)

    it('holds only the next title, progress and the next release (no synopsis or characters)', () => {
        const payload = buildWidgetPayload({
            ordered,
            allTitles: mcuTitles,
            watchStatusOf: statusFrom({ 'iron-man': 'watched', 'the-incredible-hulk': 'watched', 'iron-man-2': 'watched' }),
            anchorSlug: null,
            planNextSlug: null,
            today: TODAY,
            t,
        })
        expect(Object.keys(payload).sort()).toEqual([...WIDGET_PAYLOAD_KEYS.root].sort())
        expect(Object.keys(payload.next!).sort()).toEqual([...WIDGET_PAYLOAD_KEYS.next].sort())
        expect(Object.keys(payload.progress).sort()).toEqual([...WIDGET_PAYLOAD_KEYS.progress].sort())
        expect(Object.keys(payload.release!).sort()).toEqual([...WIDGET_PAYLOAD_KEYS.release].sort())

        const json = JSON.stringify(payload)
        const thor = lookup('thor')!
        expect(json).not.toContain(thor.overview!.slice(0, 40))
        expect(json).not.toContain('Loki')
        expect(json).not.toContain('overview')
        expect(json).not.toContain('backdrop')

        expect(payload.next).toMatchObject({ slug: 'thor', title: 'Thor', posterUrl: thor.poster_url, route: '/title/thor' })
        expect(payload.next!.position).toContain('titlePage.position.')
        expect(payload.progress).toMatchObject({ watched: 3 })
        expect(payload.release).toEqual({ slug: 'avengers-doomsday', title: 'Avengers: Doomsday', date: '2026-12-18', route: '/title/avengers-doomsday' })
    })

    it('follows the watch plan first, then "Hier ben je", and is empty when everything is watched', () => {
        const withPlan = buildWidgetPayload({ ordered, allTitles: mcuTitles, watchStatusOf: () => undefined, anchorSlug: null, planNextSlug: 'black-panther', today: TODAY, t })
        expect(withPlan.next?.slug).toBe('black-panther')

        const anchored = buildWidgetPayload({ ordered, allTitles: mcuTitles, watchStatusOf: () => undefined, anchorSlug: 'thor-ragnarok', planNextSlug: null, today: TODAY, t })
        expect(anchored.next?.slug).toBe('thor-ragnarok')

        const done = buildWidgetPayload({ ordered, allTitles: mcuTitles, watchStatusOf: () => 'watched', anchorSlug: null, planNextSlug: null, today: TODAY, t })
        expect(done.next).toBeNull()
        expect(done.progress.percent).toBe(100)
    })
})

describe('plan reminder schedule', () => {
    const on: ReminderPrefs = { plan_reminder: true, quiet_hours_start: null, quiet_hours_end: null }
    // Thursday 26 Nov 2026, 12:00 in Amsterdam (11:00 UTC).
    const now = new Date(Date.UTC(2026, 10, 26, 11, 0))

    it('converts wall-clock time in the plan zone, DST included', () => {
        expect(zonedTimeToUtc(2026, 11, 26, 20, 0, 'Europe/Amsterdam').toISOString()).toBe('2026-11-26T19:00:00.000Z')
        expect(zonedTimeToUtc(2026, 7, 1, 20, 0, 'Europe/Amsterdam').toISOString()).toBe('2026-07-01T18:00:00.000Z')
        expect(zonedTimeToUtc(2026, 11, 26, 20, 0, 'America/New_York').toISOString()).toBe('2026-11-27T01:00:00.000Z')
    })

    it('schedules the plan days at the plan time, from now on, within the horizon', () => {
        const plan = { reminderDays: [4, 6], reminderTime: '20:00', timezone: 'Europe/Amsterdam' }
        const at = reminderSchedule(plan, on, now, 7)
        expect(at.map(date => date.toISOString())).toEqual(['2026-11-26T19:00:00.000Z', '2026-11-28T19:00:00.000Z', '2026-12-03T19:00:00.000Z'])
    })

    it('skips today when the time has passed', () => {
        const plan = { reminderDays: [4], reminderTime: '09:00', timezone: 'Europe/Amsterdam' }
        expect(reminderSchedule(plan, on, now, 7).map(date => date.toISOString())).toEqual(['2026-12-03T08:00:00.000Z'])
    })

    it('respects plan_reminder, quiet hours and plans without reminders', () => {
        const plan = { reminderDays: [1, 2, 3, 4, 5, 6, 7], reminderTime: '23:00', timezone: 'Europe/Amsterdam' }
        expect(reminderSchedule(plan, { ...on, plan_reminder: false }, now)).toEqual([])
        expect(reminderSchedule(plan, { ...on, quiet_hours_start: '22:00', quiet_hours_end: '07:00' }, now)).toEqual([])
        expect(reminderSchedule(plan, { ...on, quiet_hours_start: '08:00', quiet_hours_end: '12:00' }, now)).toHaveLength(29)
        expect(reminderSchedule({ ...plan, reminderDays: [] }, on, now)).toEqual([])
        expect(reminderSchedule({ ...plan, reminderTime: null }, on, now)).toEqual([])
        expect(reminderSchedule(null, on, now)).toEqual([])
    })

    it('quiet hours may cross midnight; equal bounds mean none', () => {
        expect(inQuietHours('23:30', '22:00', '07:00')).toBe(true)
        expect(inQuietHours('06:59', '22:00', '07:00')).toBe(true)
        expect(inQuietHours('07:00', '22:00', '07:00')).toBe(false)
        expect(inQuietHours('13:00', '12:00', '14:00')).toBe(true)
        expect(inQuietHours('13:00', '12:00', '12:00')).toBe(false)
        expect(inQuietHours('13:00', null, '12:00')).toBe(false)
    })

    it('falls back to UTC for an unknown zone', () => {
        const plan = { reminderDays: [4], reminderTime: '20:00', timezone: 'Mars/Olympus' }
        expect(reminderSchedule(plan, on, now, 0).map(date => date.toISOString())).toEqual(['2026-11-26T20:00:00.000Z'])
    })
})
