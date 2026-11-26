import { compareByRelease, type OrderedTitle } from './order'

export interface RelatableTitle extends OrderedTitle {
    characters: readonly string[]
    franchise: string
}

/**
 * "Hoort bij · Zelfde personages": titles that share the most characters with
 * this one (same franchise as a tie-breaker), shown in release order.
 */
export function relatedTitles<T extends RelatableTitle>(title: RelatableTitle, titles: readonly T[], limit = 4): T[] {
    const own = new Set(title.characters)
    const scored = titles
        .filter(other => other.slug !== title.slug)
        .map((other) => {
            const shared = other.characters.filter(name => own.has(name)).length
            const sameFranchise = other.franchise === title.franchise ? 1 : 0
            return { other, shared, sameFranchise }
        })
        .filter(entry => entry.shared > 0)
        .sort((a, b) => b.shared - a.shared || b.sameFranchise - a.sameFranchise || compareByRelease(a.other, b.other))
    return scored.slice(0, limit).map(entry => entry.other).sort(compareByRelease)
}
