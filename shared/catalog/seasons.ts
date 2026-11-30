/** A title that can be one season of a show (series_key and season_number go together). */
export interface SeasonTitle {
    slug: string
    series_key?: string | null | undefined
    season_number?: number | null | undefined
}

/** All seasons of a show in season order; empty for films and shows without separate seasons. */
export function seasonsOf<T extends SeasonTitle>(titles: readonly T[], seriesKey: string | null | undefined): T[] {
    if (!seriesKey) return []
    return titles
        .filter(title => title.series_key === seriesKey && title.season_number)
        .sort((a, b) => (a.season_number ?? 0) - (b.season_number ?? 0))
}

export interface TitleCard<T extends SeasonTitle> {
    /** First season of the show in this list (poster), or the title itself. */
    lead: T
    /** First season of the show overall, for the show name; the title itself for other titles. */
    show: T
    /** The seasons in this list only; empty unless the show has more than one season overall. */
    seasons: T[]
}

/**
 * One card per film or show for a part of the catalogue, such as one phase.
 * Seasons inside `titles` share one card, at the place of the first one.
 * Seasons outside `titles` are never on the card; `all` only tells whether the
 * show has several seasons and what it is called.
 */
export function groupTitleCards<T extends SeasonTitle>(titles: readonly T[], all: readonly T[]): TitleCard<T>[] {
    const seen = new Set<string>()
    const cards: TitleCard<T>[] = []
    for (const title of titles) {
        const allSeasons = seasonsOf(all, title.series_key)
        if (allSeasons.length < 2) {
            cards.push({ lead: title, show: title, seasons: [] })
            continue
        }
        const key = title.series_key as string
        if (seen.has(key)) continue
        seen.add(key)
        const seasons = seasonsOf(titles, key)
        cards.push({ lead: seasons[0] ?? title, show: allSeasons[0] ?? title, seasons })
    }
    return cards
}
