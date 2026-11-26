/**
 * Which TMDB ids the public proxy (/api/tmdb/[tmdbId]/credits|videos) may ask
 * TMDB about: only titles in the bundled catalogue (MCU titles + multiverse
 * titles), so the proxy cannot be used as a free TMDB key for any id. Titles
 * an admin adds later only in the database are not covered until they are
 * added to data/*.json.
 */
import mcuTitles from '../../data/mcu-titles.json'
import multiverseTitles from '../../data/multiverse-titles.json'

export type TmdbProxyType = 'movie' | 'series'

interface CatalogEntry {
    type?: unknown
    tmdb_id?: unknown
    season_number?: unknown
}

/** The client maps every non-series type (movie, special) to TMDB's movie endpoint. */
function proxyType(type: unknown): TmdbProxyType {
    return type === 'series' ? 'series' : 'movie'
}

export function buildTmdbAllowlist(entries: readonly CatalogEntry[]): ReadonlySet<string> {
    const keys = new Set<string>()
    for (const entry of entries) {
        const id = Number(entry.tmdb_id)
        if (!Number.isInteger(id) || id <= 0) continue
        const type = proxyType(entry.type)
        keys.add(`${type}:${id}`)
        const season = Number(entry.season_number)
        if (type === 'series' && Number.isInteger(season) && season > 0) keys.add(`${type}:${id}:s${season}`)
    }
    return keys
}

const ALLOWLIST = buildTmdbAllowlist([...(mcuTitles as CatalogEntry[]), ...(multiverseTitles as CatalogEntry[])])

/**
 * True when the catalogue has this title (and, with a season, this season of
 * the series). Videos ignore the season; credits pass it.
 */
export function isCatalogTmdbTitle(tmdbId: number, type: TmdbProxyType, season: number | null = null, allowlist: ReadonlySet<string> = ALLOWLIST): boolean {
    return allowlist.has(season === null ? `${type}:${tmdbId}` : `${type}:${tmdbId}:s${season}`)
}
