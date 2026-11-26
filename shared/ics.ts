/**
 * Calendar export for upcoming releases (i008x "Zet in je agenda").
 *
 * Pure functions, no Nuxt or DOM. The event carries only the title and the
 * release date: no synopsis, no cast, nothing spoilery. The .ics holds an
 * all-day VEVENT with a reminder one day before (VALARM, TRIGGER -P1D).
 */

export interface CalendarEvent {
    /** Stable identity for the UID, normally the title slug. */
    slug: string
    /** SUMMARY: the title only. */
    title: string
    /** Release date as YYYY-MM-DD (all-day event). */
    date: string
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const PRODID = '-//Loregeek//Release reminders//EN'

/** Maximum line length in octets before a content line must be folded (RFC 5545 3.1). */
export const ICS_MAX_OCTETS = 75

function parseDate(date: string): Date {
    const match = ISO_DATE.exec(date)
    if (!match) throw new Error(`Invalid calendar date: ${date}`)
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
}

function pad(value: number, length = 2): string {
    return String(value).padStart(length, '0')
}

/** YYYYMMDD of a UTC date. */
function compactDate(date: Date): string {
    return `${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`
}

/** YYYY-MM-DD of the day after `date` (all-day events end exclusively). */
export function nextDay(date: string): string {
    const next = parseDate(date)
    next.setUTCDate(next.getUTCDate() + 1)
    return `${pad(next.getUTCFullYear(), 4)}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`
}

/** DTSTAMP value: YYYYMMDDTHHMMSSZ in UTC. */
function stamp(now: Date): string {
    return `${compactDate(now)}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`
}

/** Escapes a TEXT value (RFC 5545 3.3.11): backslash, semicolon, comma and newlines. */
export function escapeIcsText(value: string): string {
    return value
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r\n|\r|\n/g, '\\n')
}

/** Folds one content line at 75 octets (UTF-8); continuation lines start with one space. Never splits a character. */
export function foldIcsLine(line: string): string {
    const encoder = new TextEncoder()
    const parts: string[] = []
    let current = ''
    let used = 0
    for (const char of line) {
        const size = encoder.encode(char).length
        // Continuation lines spend one octet on the leading space.
        const limit = parts.length === 0 ? ICS_MAX_OCTETS : ICS_MAX_OCTETS - 1
        if (used + size > limit) {
            parts.push(current)
            current = ''
            used = 0
        }
        current += char
        used += size
    }
    parts.push(current)
    return parts.join('\r\n ')
}

/** Stable UID: the same title and date always give the same event, so re-importing updates it. */
export function icsUid(event: CalendarEvent): string {
    return `${event.slug}-${event.date}@loregeek.com`
}

/** Builds the iCalendar text (CRLF line endings, folded lines, trailing CRLF). */
export function buildIcs(event: CalendarEvent, now: Date = new Date()): string {
    const start = compactDate(parseDate(event.date))
    const end = compactDate(parseDate(nextDay(event.date)))
    const summary = escapeIcsText(event.title)
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        `PRODID:${PRODID}`,
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:${icsUid(event)}`,
        `DTSTAMP:${stamp(now)}`,
        `DTSTART;VALUE=DATE:${start}`,
        `DTEND;VALUE=DATE:${end}`,
        `SUMMARY:${summary}`,
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${summary}`,
        'TRIGGER:-P1D',
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR',
    ]
    return `${lines.map(foldIcsLine).join('\r\n')}\r\n`
}

/** Google Calendar "add event" link: title and all-day dates only. */
export function googleCalendarUrl(event: CalendarEvent): string {
    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: event.title,
        dates: `${compactDate(parseDate(event.date))}/${compactDate(parseDate(nextDay(event.date)))}`,
    })
    return `https://calendar.google.com/calendar/render?${params.toString()}`
}

/** Outlook (web) "add event" link: title and all-day dates only. */
export function outlookCalendarUrl(event: CalendarEvent): string {
    const params = new URLSearchParams({
        path: '/calendar/action/compose',
        rru: 'addevent',
        subject: event.title,
        startdt: event.date,
        enddt: nextDay(event.date),
        allday: 'true',
    })
    return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`
}

/** File name for the download, e.g. "avengers-doomsday.ics". */
export function icsFileName(event: CalendarEvent): string {
    return `${event.slug.replace(/[^a-z0-9-]/gi, '-')}.ics`
}
