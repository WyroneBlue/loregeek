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
    /** First season of the show (name, poster), or the title itself. */
    lead: T
    /** Every season in `all`, also from other phases; empty unless the show has more than one. */
    seasons: T[]
}

/**
 * One card per film or show. Seasons inside `titles` share one card, at the
 * place of the first one. The card lists all seasons found in `all`, so
 * seasons from different phases can be ticked in one place.
 */
export function groupTitleCards<T extends SeasonTitle>(titles: readonly T[], all: readonly T[]): TitleCard<T>[] {
    const seen = new Set<string>()
    const cards: TitleCard<T>[] = []
    for (const title of titles) {
        const seasons = seasonsOf(all, title.series_key)
        if (seasons.length < 2) {
            cards.push({ lead: title, seasons: [] })
            continue
        }
        const key = title.series_key as string
        if (seen.has(key)) continue
        seen.add(key)
        cards.push({ lead: seasons[0] as T, seasons })
    }
    return cards
}
