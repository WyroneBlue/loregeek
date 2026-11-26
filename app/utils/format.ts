/** Pure formatting helpers. Locale-aware wrappers live in composables/useFormat.ts. */

export interface RuntimeParts {
    h: number
    m: number
}

/** Splits a runtime in minutes into whole hours and remaining minutes. */
export function splitRuntime(minutes: number): RuntimeParts {
    const total = Math.max(0, Math.round(minutes))
    return { h: Math.floor(total / 60), m: total % 60 }
}

const DAY_MS = 86_400_000

function toDate(value: Date | string | number): Date {
    return value instanceof Date ? value : new Date(value)
}

/** Whole calendar days from `from` to `to` (local time), negative when `to` is earlier. */
export function calendarDaysBetween(from: Date | string | number, to: Date | string | number): number {
    const a = toDate(from)
    const b = toDate(to)
    const startA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
    const startB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
    return Math.round((startB - startA) / DAY_MS)
}

export function formatDateIntl(
    value: Date | string | number,
    locale: string,
    options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
): string {
    return new Intl.DateTimeFormat(locale, options).format(toDate(value))
}

/** "tomorrow", "in 3 days", "yesterday" in the given locale. */
export function formatRelativeDaysIntl(
    value: Date | string | number,
    locale: string,
    now: Date | string | number = new Date(),
): string {
    const days = calendarDaysBetween(now, value)
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day')
}

const TIME_AGO_UNITS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 365 * DAY_MS],
    ['month', 30 * DAY_MS],
    ['week', 7 * DAY_MS],
    ['day', DAY_MS],
    ['hour', 3_600_000],
    ['minute', 60_000],
]

/** "2 weken geleden", "1 month ago": the largest whole unit, at least minutes. */
export function formatTimeAgoIntl(
    value: Date | string | number,
    locale: string,
    now: Date | string | number = new Date(),
): string {
    const diff = toDate(now).getTime() - toDate(value).getTime()
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'always' })
    for (const [unit, ms] of TIME_AGO_UNITS) {
        if (Math.abs(diff) >= ms) return rtf.format(-Math.floor(diff / ms), unit)
    }
    return rtf.format(0, 'minute')
}
