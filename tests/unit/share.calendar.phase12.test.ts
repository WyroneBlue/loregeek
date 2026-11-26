import { describe, expect, it } from 'vitest'
import {
    buildIcs,
    escapeIcsText,
    foldIcsLine,
    googleCalendarUrl,
    icsFileName,
    icsUid,
    nextDay,
    outlookCalendarUrl,
    type CalendarEvent,
} from '../../shared/ics'
import {
    MAX_SHARE_POSTERS,
    posterProxyPath,
    posterRowPositions,
    SHARE_SIZES,
    selectShareTitles,
    shareLayout,
    wrapHeadline,
} from '../../shared/share'
import { INSTALL_SNOOZE_DAYS, installMode, isIosDevice, isSnoozed } from '../../app/utils/installPrompt'
import type { WatchStatus } from '../../shared/catalog/progress'

const DOOMSDAY: CalendarEvent = { slug: 'avengers-doomsday', title: 'Avengers: Doomsday', date: '2026-12-18' }
const NOW = new Date('2026-11-26T12:34:56Z')

describe('shared/ics', () => {
    it('builds the golden all-day event with a reminder one day before (CRLF)', () => {
        const expected = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Loregeek//Release reminders//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            'UID:avengers-doomsday-2026-12-18@loregeek.com',
            'DTSTAMP:20261126T123456Z',
            'DTSTART;VALUE=DATE:20261218',
            'DTEND;VALUE=DATE:20261219',
            'SUMMARY:Avengers: Doomsday',
            'TRANSP:TRANSPARENT',
            'BEGIN:VALARM',
            'ACTION:DISPLAY',
            'DESCRIPTION:Avengers: Doomsday',
            'TRIGGER:-P1D',
            'END:VALARM',
            'END:VEVENT',
            'END:VCALENDAR',
            '',
        ].join('\r\n')
        expect(buildIcs(DOOMSDAY, NOW)).toBe(expected)
    })

    it('uses only CRLF line endings', () => {
        const ics = buildIcs(DOOMSDAY, NOW)
        expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    })

    it('ends an all-day event on the next day, across month and year borders', () => {
        expect(nextDay('2026-12-31')).toBe('2027-01-01')
        expect(nextDay('2028-02-28')).toBe('2028-02-29')
        expect(nextDay('2026-11-30')).toBe('2026-12-01')
        expect(buildIcs({ ...DOOMSDAY, date: '2026-12-31' }, NOW)).toContain('DTEND;VALUE=DATE:20270101')
    })

    it('escapes commas, semicolons, backslashes and newlines', () => {
        expect(escapeIcsText('Thor, Loki; Hela \\ Odin\nEnd')).toBe('Thor\\, Loki\\; Hela \\\\ Odin\\nEnd')
        const ics = buildIcs({ slug: 'x', title: 'A, B; C', date: '2026-01-02' }, NOW)
        expect(ics).toContain('SUMMARY:A\\, B\\; C\r\n')
    })

    it('folds lines at 75 octets without splitting characters', () => {
        const long = `SUMMARY:${'Avengers '.repeat(20)}`
        const folded = foldIcsLine(long)
        const lines = folded.split('\r\n')
        expect(lines.length).toBeGreaterThan(1)
        const encoder = new TextEncoder()
        for (const line of lines) expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
        for (const line of lines.slice(1)) expect(line.startsWith(' ')).toBe(true)
        // Unfolding gives the original back.
        expect(folded.replace(/\r\n /g, '')).toBe(long)

        // Multi-byte characters stay whole.
        const accents = `SUMMARY:${'é'.repeat(60)}`
        const foldedAccents = foldIcsLine(accents)
        expect(foldedAccents.replace(/\r\n /g, '')).toBe(accents)
        for (const line of foldedAccents.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
    })

    it('keeps the UID stable for the same title and date', () => {
        expect(icsUid(DOOMSDAY)).toBe('avengers-doomsday-2026-12-18@loregeek.com')
        expect(buildIcs(DOOMSDAY, NOW)).toContain(icsUid(DOOMSDAY))
        const later = buildIcs(DOOMSDAY, new Date('2026-12-01T00:00:00Z'))
        expect(later).toContain(icsUid(DOOMSDAY))
    })

    it('carries only the title and the date (no description beyond the title)', () => {
        const ics = buildIcs(DOOMSDAY, NOW)
        expect(ics).not.toMatch(/LOCATION|ATTENDEE|URL:/)
        expect(ics.match(/DESCRIPTION:(.*)\r\n/)?.[1]).toBe('Avengers: Doomsday')
    })

    it('rejects an invalid date', () => {
        expect(() => buildIcs({ ...DOOMSDAY, date: '18-12-2026' }, NOW)).toThrow()
    })

    it('builds the Google Calendar link with title and all-day dates only', () => {
        const url = new URL(googleCalendarUrl(DOOMSDAY))
        expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
        expect(url.searchParams.get('action')).toBe('TEMPLATE')
        expect(url.searchParams.get('text')).toBe('Avengers: Doomsday')
        expect(url.searchParams.get('dates')).toBe('20261218/20261219')
        expect([...url.searchParams.keys()].sort()).toEqual(['action', 'dates', 'text'])
    })

    it('builds the Outlook link with title and all-day dates only', () => {
        const url = new URL(outlookCalendarUrl(DOOMSDAY))
        expect(url.origin + url.pathname).toBe('https://outlook.live.com/calendar/0/deeplink/compose')
        expect(url.searchParams.get('subject')).toBe('Avengers: Doomsday')
        expect(url.searchParams.get('startdt')).toBe('2026-12-18')
        expect(url.searchParams.get('enddt')).toBe('2026-12-19')
        expect(url.searchParams.get('allday')).toBe('true')
        expect(url.searchParams.has('body')).toBe(false)
    })

    it('makes a safe file name', () => {
        expect(icsFileName(DOOMSDAY)).toBe('avengers-doomsday.ics')
        expect(icsFileName({ ...DOOMSDAY, slug: 'a/b c' })).toBe('a-b-c.ics')
    })
})

describe('shared/share', () => {
    const titles = Array.from({ length: 8 }, (_, index) => ({
        slug: `title-${index + 1}`,
        poster_url: `https://image.tmdb.org/t/p/w500/p${index + 1}.jpg`,
    }))

    it('only selects watched titles, never queued, skipped, open or unknown ones', () => {
        const status = new Map<string, WatchStatus>([
            ['title-1', 'watched'],
            ['title-2', 'queued'],
            ['title-3', 'skipped'],
            ['title-4', 'watched'],
        ])
        const picked = selectShareTitles(titles, status)
        expect(picked.map(title => title.slug)).toEqual(['title-1', 'title-4'])
    })

    it('skips watched titles without a poster', () => {
        const status = new Map<string, WatchStatus>([['a', 'watched'], ['b', 'watched']])
        const picked = selectShareTitles([{ slug: 'a', poster_url: null }, { slug: 'b', poster_url: 'https://image.tmdb.org/t/p/w500/b.jpg' }], status)
        expect(picked.map(title => title.slug)).toEqual(['b'])
    })

    it('keeps the last six when more are watched', () => {
        const all = new Map<string, WatchStatus>(titles.map(title => [title.slug, 'watched']))
        const picked = selectShareTitles(titles, all)
        expect(picked).toHaveLength(MAX_SHARE_POSTERS)
        expect(picked[0]!.slug).toBe('title-3')
        expect(picked.at(-1)!.slug).toBe('title-8')
    })

    it('accepts a lookup function as the status source', () => {
        expect(selectShareTitles(titles, slug => (slug === 'title-2' ? 'watched' : undefined)).map(title => title.slug)).toEqual(['title-2'])
    })

    it('returns nothing when nothing is watched', () => {
        expect(selectShareTitles(titles, new Map())).toEqual([])
    })

    it('routes posters through the same-origin proxy and refuses other hosts', () => {
        expect(posterProxyPath('https://image.tmdb.org/t/p/w500/78lPtwv72eTNqFW9COBYI0dWDJa.jpg')).toBe('/api/poster/w500/78lPtwv72eTNqFW9COBYI0dWDJa.jpg')
        expect(posterProxyPath('https://image.tmdb.org/t/p/original/abc.jpg')).toBe('/api/poster/w500/abc.jpg')
        expect(posterProxyPath('https://evil.example/t/p/w500/abc.jpg')).toBeNull()
        expect(posterProxyPath(null)).toBeNull()
    })

    it('uses the 1080x1920 and 1080x1080 sizes', () => {
        expect(SHARE_SIZES.story).toEqual({ width: 1080, height: 1920 })
        expect(SHARE_SIZES.square).toEqual({ width: 1080, height: 1080 })
    })

    it('fits a full poster row inside the padding for both formats', () => {
        for (const format of ['story', 'square'] as const) {
            const layout = shareLayout(format)
            const xs = posterRowPositions(layout, MAX_SHARE_POSTERS)
            expect(xs[0]).toBeGreaterThanOrEqual(layout.padding - 2)
            expect(xs.at(-1)! + layout.posterWidth).toBeLessThanOrEqual(layout.width - layout.padding + 2)
            expect(layout.posterHeight).toBeCloseTo(layout.posterWidth * 1.5, -1)
        }
    })

    it('centres a short poster row', () => {
        const layout = shareLayout('story')
        const xs = posterRowPositions(layout, 2)
        const right = xs[1]! + layout.posterWidth
        expect(xs[0]).toBe(layout.width - right)
    })

    it('wraps a headline into lines that fit, or reports that it does not', () => {
        const measure = (value: string) => value.length * 10
        expect(wrapHeadline('IK HEB FASE 1 UIT', measure, 1000, 2)).toEqual(['IK HEB FASE 1 UIT'])
        expect(wrapHeadline('IK HEB FASE 1 UIT', measure, 100, 2)).toEqual(['IK HEB', 'FASE 1 UIT'])
        expect(wrapHeadline('IK HEB FASE 1 UIT', measure, 100, 1)).toBeNull()
        expect(wrapHeadline('SUPERCALIFRAGILISTIC', measure, 100, 3)).toBeNull()
    })
})

describe('install prompt rules', () => {
    const base = { installed: false, canPrompt: false, ios: false, dismissedAt: null as string | null, now: NOW }

    it('shows the prompt when the browser can install', () => {
        expect(installMode({ ...base, canPrompt: true })).toBe('prompt')
    })

    it('shows the manual steps on iOS, which has no install event', () => {
        expect(installMode({ ...base, ios: true })).toBe('ios')
    })

    it('prefers the real prompt over the iOS steps', () => {
        expect(installMode({ ...base, canPrompt: true, ios: true })).toBe('prompt')
    })

    it('is hidden when the app already runs standalone or natively', () => {
        expect(installMode({ ...base, installed: true, canPrompt: true })).toBeNull()
        expect(installMode({ ...base, installed: true, ios: true })).toBeNull()
    })

    it('is hidden when nothing can install', () => {
        expect(installMode(base)).toBeNull()
    })

    it('stays away for 30 days after a dismissal, then returns', () => {
        const dismissed = '2026-11-20T10:00:00Z'
        expect(isSnoozed(dismissed, NOW)).toBe(true)
        expect(installMode({ ...base, canPrompt: true, dismissedAt: dismissed })).toBeNull()
        const later = new Date(Date.parse(dismissed) + (INSTALL_SNOOZE_DAYS + 1) * 86_400_000)
        expect(installMode({ ...base, canPrompt: true, dismissedAt: dismissed, now: later })).toBe('prompt')
    })

    it('ignores a broken dismissal value', () => {
        expect(isSnoozed('not a date', NOW)).toBe(false)
    })

    it('detects iOS, including iPadOS posing as a Mac', () => {
        expect(isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5)).toBe(true)
        expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true)
        expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false)
        expect(isIosDevice('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l', 5)).toBe(false)
    })
})
