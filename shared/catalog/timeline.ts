import { SAGAS, TITLE_TYPES, type ReleaseStatus, type Saga, type TitleType } from '../schemas/title'
import type { WatchStatus } from './progress'

/** Status lookup by slug; undefined means "open" (no status yet). */
export type StatusLookup = (slug: string) => WatchStatus | undefined

// ---------------------------------------------------------------------------
// Filters: mode is a setting; the filters are type + status + saga.
// Within a group any selected value matches; groups combine with AND.
// Nothing selected in a group means "everything" ("Kies je niets, dan zie je alles").
// ---------------------------------------------------------------------------

/** unwatched = not watched and not skipped (queued titles count as unwatched). */
export const STATUS_FILTERS = ['unwatched', 'watched', 'queued'] as const
export type StatusFilter = (typeof STATUS_FILTERS)[number]

export interface TimelineFilters {
    types: TitleType[]
    statuses: StatusFilter[]
    sagas: Saga[]
}

export function emptyFilters(): TimelineFilters {
    return { types: [], statuses: [], sagas: [] }
}

export function activeFilterCount(filters: TimelineFilters): number {
    return filters.types.length + filters.statuses.length + filters.sagas.length
}

export function matchesStatusFilter(status: WatchStatus | undefined, filter: StatusFilter): boolean {
    switch (filter) {
        case 'unwatched':
            return status !== 'watched' && status !== 'skipped'
        case 'watched':
            return status === 'watched'
        case 'queued':
            return status === 'queued'
    }
}

export interface FilterableTitle {
    slug: string
    type: TitleType
    saga: Saga | null
}

export function matchesFilters(title: FilterableTitle, filters: TimelineFilters, statusOf: StatusLookup): boolean {
    if (filters.types.length > 0 && !filters.types.includes(title.type)) return false
    if (filters.sagas.length > 0 && (title.saga === null || !filters.sagas.includes(title.saga))) return false
    if (filters.statuses.length > 0) {
        const status = statusOf(title.slug)
        if (!filters.statuses.some(filter => matchesStatusFilter(status, filter))) return false
    }
    return true
}

export function applyFilters<T extends FilterableTitle>(titles: readonly T[], filters: TimelineFilters, statusOf: StatusLookup): T[] {
    return titles.filter(title => matchesFilters(title, filters, statusOf))
}

/** Titles per type ("Films · 40"); types without titles are 0. */
export function countByType(titles: readonly { type: TitleType }[]): Record<TitleType, number> {
    const counts = Object.fromEntries(TITLE_TYPES.map(type => [type, 0])) as Record<TitleType, number>
    for (const title of titles) counts[title.type]++
    return counts
}

/** Sagas that occur in the titles, in canonical order. */
export function sagasIn(titles: readonly { saga: Saga | null }[]): Saga[] {
    const present = new Set(titles.map(title => title.saga))
    return SAGAS.filter(saga => present.has(saga))
}

/** Drops filter values that the current mode cannot match (e.g. Netflix Saga after leaving Alles). */
export function pruneFilters(filters: TimelineFilters, titles: readonly FilterableTitle[]): TimelineFilters {
    const types = countByType(titles)
    const sagas = new Set(sagasIn(titles))
    return {
        types: filters.types.filter(type => types[type] > 0),
        statuses: [...filters.statuses],
        sagas: filters.sagas.filter(saga => sagas.has(saga)),
    }
}

// ---------------------------------------------------------------------------
// "Hier ben je"
// ---------------------------------------------------------------------------

export interface HereCandidate {
    slug: string
    release_status: ReleaseStatus
}

/**
 * The "Hier ben je" marker: right after the last watched title. It is the
 * first released title after that one that is neither watched nor skipped;
 * with nothing watched yet, the first such title from the start. Open titles
 * before the marker stay open: they are "gemist" (selectMissedSlugs). With an
 * anchor (profiles.here_title_id, set by jump-in) everything before the
 * anchor is left out, so earlier titles never count and never pull the
 * marker back. Null when nothing is left.
 */
export function selectHereSlug(ordered: readonly HereCandidate[], statusOf: StatusLookup, anchorSlug?: string | null): string | null {
    const start = anchorStart(ordered, anchorSlug)
    for (let i = afterLastWatched(ordered, statusOf, start); i < ordered.length; i++) {
        const title = ordered[i]!
        if (title.release_status !== 'released') continue
        const status = statusOf(title.slug)
        if (status !== 'watched' && status !== 'skipped') return title.slug
    }
    return null
}

/**
 * Titles the user passed without watching: released, open or queued (not
 * skipped, which is a choice) and before the last watched title. Titles
 * before a jump-in anchor never count.
 */
export function selectMissedSlugs(ordered: readonly HereCandidate[], statusOf: StatusLookup, anchorSlug?: string | null): Set<string> {
    const start = anchorStart(ordered, anchorSlug)
    const missed = new Set<string>()
    const end = afterLastWatched(ordered, statusOf, start) - 1
    for (let i = start; i < end; i++) {
        const title = ordered[i]!
        if (title.release_status !== 'released') continue
        const status = statusOf(title.slug)
        if (status !== 'watched' && status !== 'skipped') missed.add(title.slug)
    }
    return missed
}

/** The first index after `current`, or the first one again after the last; null when there are none. `indices` is ascending. */
export function nextInCycle(indices: readonly number[], current: number): number | null {
    return indices.find(index => index > current) ?? indices[0] ?? null
}

function anchorStart(ordered: readonly HereCandidate[], anchorSlug?: string | null): number {
    return Math.max(0, anchorSlug ? ordered.findIndex(title => title.slug === anchorSlug) : -1)
}

/** Index after the last watched title from `start` on; `start` when none is watched. */
function afterLastWatched(ordered: readonly HereCandidate[], statusOf: StatusLookup, start: number): number {
    for (let i = ordered.length - 1; i >= start; i--) {
        if (statusOf(ordered[i]!.slug) === 'watched') return i + 1
    }
    return start
}

// ---------------------------------------------------------------------------
// Sync: local entries vs account rows.
// ---------------------------------------------------------------------------

export interface ProgressEntry {
    status: WatchStatus
    /** ISO timestamp of the last change. */
    at: string
}

export type ProgressEntries = Record<string, ProgressEntry>

/**
 * Merges two progress sets. Conflict rule: watched wins; otherwise the most
 * recent change wins (ties go to `incoming`). Slugs present on one side only
 * are kept.
 */
export function mergeProgressEntries(base: ProgressEntries, incoming: ProgressEntries): ProgressEntries {
    const result: ProgressEntries = { ...base }
    for (const [slug, next] of Object.entries(incoming)) {
        const current = result[slug]
        if (!current) {
            result[slug] = next
            continue
        }
        if (current.status === 'watched' && next.status !== 'watched') continue
        if (next.status === 'watched' && current.status !== 'watched') {
            result[slug] = next
            continue
        }
        result[slug] = next.at >= current.at ? next : current
    }
    return result
}
