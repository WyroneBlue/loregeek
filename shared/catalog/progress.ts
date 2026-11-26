export const WATCH_STATUSES = ['watched', 'queued', 'skipped'] as const
export type WatchStatus = (typeof WATCH_STATUSES)[number]

export interface ProgressSummary {
    watched: number
    skipped: number
    /** Denominator: titles in scope minus skipped ones ("2 van 60"). */
    total: number
    /** 0-100, rounded down so 100 only shows when everything is done. */
    percent: number
}

export function computeProgress(
    slugs: readonly string[],
    statusOf: ReadonlyMap<string, WatchStatus>,
): ProgressSummary {
    let watched = 0
    let skipped = 0
    for (const slug of slugs) {
        const status = statusOf.get(slug)
        if (status === 'watched') watched++
        else if (status === 'skipped') skipped++
    }
    const total = slugs.length - skipped
    const percent = total === 0 ? 0 : Math.floor((watched / total) * 100)
    return { watched, skipped, total, percent }
}

export interface RuntimeTitle {
    runtime_minutes: number | null
}

export interface RuntimeTotal {
    minutes: number
    hours: number
    /** Titles without a runtime; when > 0 the total is a lower bound. */
    missingRuntime: number
    isLowerBound: boolean
}

export function runtimeTotal(titles: readonly RuntimeTitle[]): RuntimeTotal {
    let minutes = 0
    let missingRuntime = 0
    for (const title of titles) {
        if (title.runtime_minutes === null) missingRuntime++
        else minutes += title.runtime_minutes
    }
    return { minutes, hours: minutes / 60, missingRuntime, isLowerBound: missingRuntime > 0 }
}

/** Hours are always shown as an approximation ("± 363"); runtimes are never exact. */
export function approxHoursLabel(total: Pick<RuntimeTotal, 'hours'>): string {
    return `± ${Math.round(total.hours)}`
}
