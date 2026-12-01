import type { PhaseLabel, ReleaseStatus, TitleType } from '../schemas/title'
import { phaseNumber } from './phases'
import { prerequisiteChain, type PrerequisiteIndex } from './prerequisites'

const DAY_MS = 86_400_000

/** Parses an ISO date (YYYY-MM-DD) as a local calendar day, so the day never shifts with the timezone. */
export function parseIsoDate(date: string): Date {
    const [y, m, d] = date.split('-').map(Number)
    return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1)
}

/** Whole calendar days from `today` until `date` (0 = today, negative = past). */
export function daysUntil(date: string, today: Date): number {
    const target = parseIsoDate(date)
    const a = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
    const b = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
    return Math.round((b - a) / DAY_MS)
}

export interface ReleaseTitle {
    slug: string
    title: string
    type: TitleType
    release_date: string
    release_status: ReleaseStatus
    phase: PhaseLabel | null
}

/** The first film that comes out after today (upcoming or announced), or null: the countdown is about cinemas. */
export function nextUpcomingRelease<T extends ReleaseTitle>(titles: readonly T[], today: Date): T | null {
    let best: T | null = null
    for (const title of titles) {
        if (title.type !== 'movie' || title.release_status === 'released') continue
        if (daysUntil(title.release_date, today) <= 0) continue
        if (!best || title.release_date < best.release_date) best = title
    }
    return best
}

/** A film released today ("Vandaag in de bioscoop"), or null. */
export function releasedToday<T extends ReleaseTitle>(titles: readonly T[], today: Date): T | null {
    return titles.find(title => title.type === 'movie' && daysUntil(title.release_date, today) === 0) ?? null
}

/** "Avengers: Doomsday" -> "Doomsday"; titles without a colon stay whole. */
export function shortTitle(title: string): string {
    const index = title.lastIndexOf(': ')
    return index === -1 ? title : title.slice(index + 2)
}

/**
 * Release-day hero rule (build note): key art can show characters and so
 * spoil, so until the user reaches the release's phase the hero uses a
 * typographic title card. "Reached" = the user's "Hier ben je" title is in
 * that phase or later, or nothing is left to watch (hereTitle null).
 */
export function canShowKeyArt(release: { phase: PhaseLabel | null }, hereTitle: { phase: PhaseLabel | null } | null): boolean {
    if (hereTitle === null) return true
    const target = phaseNumber(release.phase)
    const here = phaseNumber(hereTitle.phase)
    if (target === null || here === null) return false
    return here >= target
}

/**
 * Title page backdrop: on the release day the backdrop is the new key art, so
 * it follows the same rule as the home hero (canShowKeyArt). On any other day
 * the backdrop shows as usual.
 */
export function canShowTitleBackdrop(
    title: { release_date: string, phase: PhaseLabel | null },
    hereTitle: { phase: PhaseLabel | null } | null,
    today: Date,
): boolean {
    if (daysUntil(title.release_date, today) !== 0) return true
    return canShowKeyArt(title, hereTitle)
}

export interface ReadinessCount {
    /** Prerequisite titles still to watch before the target. */
    remaining: number
    /** Size of the whole prerequisite chain (0 when unknown). */
    total: number
}

/** "Nog 8 titels vóór Doomsday": the recursive prerequisite chain minus watched titles. */
export function readinessCount(target: string, index: PrerequisiteIndex, watched: ReadonlySet<string>): ReadinessCount {
    return {
        remaining: prerequisiteChain(target, index, { watched }).length,
        total: prerequisiteChain(target, index).length,
    }
}

export interface Countdown<T extends ReleaseTitle> {
    title: T
    days: number
    readiness: ReadinessCount
    /** Upcoming key art can show who returns: only once the viewer reached that phase. */
    showArt: boolean
}

/** Home countdown to the next release (C44ko2 / ygmiY), with the key-art gate. */
export function countdownTo<T extends ReleaseTitle>(
    titles: readonly T[],
    today: Date,
    index: PrerequisiteIndex,
    watched: ReadonlySet<string>,
    hereTitle: { phase: PhaseLabel | null } | null,
): Countdown<T> | null {
    const next = nextUpcomingRelease(titles, today)
    if (!next) return null
    return {
        title: next,
        days: daysUntil(next.release_date, today),
        readiness: readinessCount(next.slug, index, watched),
        showArt: canShowKeyArt(next, hereTitle),
    }
}

export interface PhasePosition {
    phase: PhaseLabel
    /** 1-based position inside the phase. */
    index: number
    total: number
    /** True when every title of the phase is a film ("film 4 van 6" vs "titel 11 van 15"). */
    allMovies: boolean
}

/** Position of a title inside its phase, within the given (ordered) titles of the active mode. */
export function phasePosition<T extends { slug: string, phase: PhaseLabel | null, type: TitleType }>(
    slug: string,
    ordered: readonly T[],
): PhasePosition | null {
    const title = ordered.find(entry => entry.slug === slug)
    if (!title?.phase) return null
    const inPhase = ordered.filter(entry => entry.phase === title.phase)
    return {
        phase: title.phase,
        index: inPhase.findIndex(entry => entry.slug === slug) + 1,
        total: inPhase.length,
        allMovies: inPhase.every(entry => entry.type === 'movie'),
    }
}
