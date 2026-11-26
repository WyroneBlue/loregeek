import { compareByRelease, type OrderedTitle } from './order'

export interface RelatableTitle extends OrderedTitle {
    characters: readonly string[]
    franchise: string
}

export interface RelatedViewer {
    spoilerFilterOn: boolean
    watched: ReadonlySet<string>
    /** The "Hier ben je" (next-up) title, if any. */
    hereSlug: string | null
}

/**
 * Which other titles "Zelfde personages" may name. A later unwatched title
 * with the same characters reveals that a character returns, so with the
 * spoiler filter on only watched titles, the next-up title and titles released
 * before this one qualify. With the filter off (or no viewer) every title does.
 */
export function isRelatedAllowed(other: OrderedTitle, title: OrderedTitle, viewer?: RelatedViewer): boolean {
    if (!viewer?.spoilerFilterOn) return true
    if (viewer.watched.has(other.slug) || other.slug === viewer.hereSlug) return true
    return compareByRelease(other, title) < 0
}

/**
 * "Hoort bij · Zelfde personages": titles that share the most characters with
 * this one (same franchise as a tie-breaker), shown in release order. Titles
 * the viewer may not see yet (isRelatedAllowed) are left out before the limit.
 */
export function relatedTitles<T extends RelatableTitle>(title: RelatableTitle, titles: readonly T[], limit = 4, viewer?: RelatedViewer): T[] {
    const own = new Set(title.characters)
    const scored = titles
        .filter(other => other.slug !== title.slug && isRelatedAllowed(other, title, viewer))
        .map((other) => {
            const shared = other.characters.filter(name => own.has(name)).length
            const sameFranchise = other.franchise === title.franchise ? 1 : 0
            return { other, shared, sameFranchise }
        })
        .filter(entry => entry.shared > 0)
        .sort((a, b) => b.shared - a.shared || b.sameFranchise - a.sameFranchise || compareByRelease(a.other, b.other))
    return scored.slice(0, limit).map(entry => entry.other).sort(compareByRelease)
}
