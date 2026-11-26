import { filterTrailerVideos, type TrailerVideo } from '#shared/catalog'
import type { TitleType } from '#shared/schemas'

/**
 * TMDB data through our own server routes (the TMDB key never reaches the
 * client): credits for the title page and trailers for the trailer sheet.
 * Responses are validated before use; anything unexpected counts as "no data".
 */

export interface TitleCredits {
    directors: string[]
    cast: string[]
    episodeCount: number | null
}

export interface TmdbTitleRef {
    tmdb_id: number
    type: TitleType
    season_number?: number
}

function stringList(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '') : []
}

export function parseCredits(value: unknown): TitleCredits | null {
    if (typeof value !== 'object' || value === null) return null
    const record = value as Record<string, unknown>
    if (!Array.isArray(record.directors) && !Array.isArray(record.cast)) return null
    const episodes = record.episodeCount
    return {
        directors: stringList(record.directors),
        cast: stringList(record.cast),
        episodeCount: typeof episodes === 'number' && episodes > 0 ? episodes : null,
    }
}

/** Client guard on top of the server filter: only trailers and teasers. */
export function parseTrailers(value: unknown): TrailerVideo[] {
    if (typeof value !== 'object' || value === null) return []
    return filterTrailerVideos((value as Record<string, unknown>).videos)
}

/** "https://www.youtube.com/watch?v=KEY" from the bundled data, as a fallback trailer. */
export function trailerFromUrl(url: string | null | undefined): TrailerVideo | null {
    if (!url) return null
    try {
        const parsed = new URL(url)
        const key = parsed.hostname === 'youtu.be' ? parsed.pathname.slice(1) : parsed.searchParams.get('v')
        return filterTrailerVideos([{ key, name: 'Trailer', type: 'Trailer', official: true }])[0] ?? null
    }
    catch {
        return null
    }
}

const apiType = (type: TitleType) => (type === 'series' ? 'series' : 'movie')

export function useTMDB() {
    // Same API base as every other server call (absolute origin in the native build).
    const { api } = useApi()
    const creditsCache = useState<Record<string, TitleCredits | null>>('tmdb-credits', () => ({}))

    function creditsKey(ref: TmdbTitleRef): string {
        return `${ref.tmdb_id}:${apiType(ref.type)}:${ref.season_number ?? 0}`
    }

    async function fetchCredits(ref: TmdbTitleRef): Promise<TitleCredits | null> {
        const key = creditsKey(ref)
        if (key in creditsCache.value) return creditsCache.value[key] ?? null
        let credits: TitleCredits | null = null
        try {
            const query: Record<string, string> = { type: apiType(ref.type) }
            if (ref.season_number) query.season = String(ref.season_number)
            credits = parseCredits(await api<unknown>(`/api/tmdb/${ref.tmdb_id}/credits`, { query, auth: 'none' }))
        }
        catch {
            credits = null
        }
        creditsCache.value = { ...creditsCache.value, [key]: credits }
        return credits
    }

    async function fetchTrailers(ref: TmdbTitleRef): Promise<TrailerVideo[]> {
        const response = await api<unknown>(`/api/tmdb/${ref.tmdb_id}/videos`, { query: { type: apiType(ref.type) }, auth: 'none' })
        return parseTrailers(response)
    }

    return { fetchCredits, fetchTrailers }
}
