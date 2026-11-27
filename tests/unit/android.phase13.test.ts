import { describe, expect, it } from 'vitest'
import { sortTitles, titlesForMode, type WatchStatus } from '#shared/catalog'
import { mcuTitles } from '~/data/catalog'
import { resolvePlatform } from '~/plugins/native/platform'
import { inQuietHours, reminderSchedule, zonedTimeToUtc, type ReminderPrefs } from '~/utils/planReminders'
import { buildWidgetPayload, WIDGET_PAYLOAD_KEYS } from '~/utils/widgetPayload'

/**
 * Phase 13: Android (widget payload, plan reminders). Everything here is
 * pure; the device check is manual. SpoilerGuard is only a link to its
 * website (tests/unit/spoilerGuardLink.test.ts).
 */

const TODAY = new Date(2026, 10, 26) // 26 Nov 2026, Doomsday comes out 18 Dec 2026.
const byslug = new Map(mcuTitles.map(title => [title.slug, title]))
const lookup = (slug: string) => byslug.get(slug)
const inDepth = titlesForMode(mcuTitles, 'in_depth')

function statusFrom(map: Record<string, WatchStatus>) {
    return (slug: string) => map[slug]
}

describe('platform', () => {
    it('resolves unknown Capacitor platforms to web; the stub override wins', () => {
        expect(resolvePlatform('web')).toBe('web')
        expect(resolvePlatform('electron')).toBe('web')
        expect(resolvePlatform('android')).toBe('android')
        expect(resolvePlatform('web', 'android')).toBe('android')
        expect(resolvePlatform('android', null)).toBe('android')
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
