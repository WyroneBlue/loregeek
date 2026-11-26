export const SORT_ORDERS = ['release', 'story'] as const
export type SortOrder = (typeof SORT_ORDERS)[number]

export interface OrderedTitle {
    slug: string
    release_date: string
    chronology_index: number
    story_order: number
}

/** Release order: release date, then the curated chronology_index, then slug for stability. */
export function compareByRelease(a: OrderedTitle, b: OrderedTitle): number {
    return a.release_date.localeCompare(b.release_date)
        || a.chronology_index - b.chronology_index
        || a.slug.localeCompare(b.slug)
}

/** Story (in-universe) order: story_order, ties broken by release order. */
export function compareByStory(a: OrderedTitle, b: OrderedTitle): number {
    return a.story_order - b.story_order || compareByRelease(a, b)
}

export function sortTitles<T extends OrderedTitle>(titles: readonly T[], order: SortOrder): T[] {
    const compare = order === 'release' ? compareByRelease : compareByStory
    return [...titles].sort(compare)
}

/** Slug -> position in the given order; handy for comparing "earlier/later". */
export function orderIndex<T extends OrderedTitle>(titles: readonly T[], order: SortOrder): Map<string, number> {
    return new Map(sortTitles(titles, order).map((title, index) => [title.slug, index]))
}
