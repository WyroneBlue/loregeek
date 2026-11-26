import { parseIsoDate } from '#shared/catalog'

/** Home pages of the streaming services in the data (no per-title deep links yet). */
const STREAMING_HOMES: Record<string, string> = {
    'Disney+': 'https://www.disneyplus.com/',
    'Netflix': 'https://www.netflix.com/',
    'Prime Video': 'https://www.primevideo.com/',
}

export function streamingUrl(platform: string | null | undefined): string | null {
    return platform ? STREAMING_HOMES[platform] ?? null : null
}

function compactDate(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

/**
 * Google Calendar "add event" link: an all-day event with only the title and
 * the release date (build note). The .ics download arrives in phase 12.
 */
export function googleCalendarUrl(title: string, isoDate: string): string {
    const start = parseIsoDate(isoDate)
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1)
    const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${compactDate(start)}/${compactDate(end)}` })
    return `https://calendar.google.com/calendar/render?${params.toString()}`
}
