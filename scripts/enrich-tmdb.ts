/**
 * Fills TMDB data into the bundled title files (data/mcu-titles.json and
 * data/multiverse-titles.json).
 *
 *   npx tsx scripts/enrich-tmdb.ts             fill missing poster, backdrop, synopsis and trailer
 *   npx tsx scripts/enrich-tmdb.ts --localize  also (re)set the English poster and synopsis and
 *                                              the per-language ones (`localized`) for every title
 *
 * poster_url and overview are English; `localized` holds the TMDB poster and
 * synopsis of the other interface languages (shared/catalog/localized.ts).
 */
import mcuTitlesJson from '../data/mcu-titles.json'
import multiverseTitlesJson from '../data/multiverse-titles.json'
import { writeFileSync } from 'fs'
import { resolve } from 'path'
import type { TitleLocalized } from '../shared/catalog/localized'
import { extractTmdbLocalized, TMDB_LOCALIZED_QUERY } from '../shared/tmdbLocalized'

const TMDB_BASE = 'https://api.themoviedb.org/3'
const TMDB_IMAGE = 'https://image.tmdb.org/t/p'
const LOCALIZE = process.argv.includes('--localize')

// Prefer the v4 read access token (Bearer header); the v3 key goes in the query.
const READ_TOKEN = process.env.TMDB_READ_TOKEN
const API_KEY = process.env.TMDB_API_KEY
if (!READ_TOKEN && !API_KEY) {
    console.error('Set TMDB_READ_TOKEN (preferred) or TMDB_API_KEY')
    process.exit(1)
}

/** Never logs the URL: with a v3 key it contains the key. */
function tmdbGet(path: string, query: Record<string, string> = {}): Promise<Response> {
    const url = new URL(`${TMDB_BASE}${path}`)
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
    if (!READ_TOKEN) url.searchParams.set('api_key', API_KEY!)
    return fetch(url, { headers: READ_TOKEN ? { Authorization: `Bearer ${READ_TOKEN}` } : {} })
}

interface TmdbTitle {
    tmdb_id: number
    type: string
    title: string
    slug: string
    poster_url?: string | null
    backdrop_url?: string | null
    overview?: string | null
    localized?: TitleLocalized
    trailer_url?: string | null
    [key: string]: unknown
}

interface TmdbVideoResult {
    key?: string
    type?: string
    site?: string
    official?: boolean
}

async function fetchDetails(tmdbId: number, mediaType: 'movie' | 'tv'): Promise<Record<string, unknown>> {
    const res = await tmdbGet(`/${mediaType}/${tmdbId}`, { ...TMDB_LOCALIZED_QUERY })
    if (!res.ok) throw new Error(`TMDB ${res.status} for ${tmdbId}`)
    return await res.json() as Record<string, unknown>
}

async function fetchTrailerUrl(tmdbId: number, mediaType: 'movie' | 'tv'): Promise<string | null> {
    const res = await tmdbGet(`/${mediaType}/${tmdbId}/videos`)
    if (!res.ok) return null
    const data = await res.json() as { results?: TmdbVideoResult[] }
    const trailers = (data.results ?? []).filter(v => v.site === 'YouTube' && v.key && v.type === 'Trailer')
    const trailer = trailers.find(v => v.official) ?? trailers[0]
    return trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null
}

/** Puts `localized` right after `overview`, so the data files stay readable. */
function withLocalized(title: TmdbTitle, localized: TitleLocalized | undefined): TmdbTitle {
    const result: TmdbTitle = {} as TmdbTitle
    for (const [key, value] of Object.entries(title)) {
        if (key === 'localized') continue
        result[key] = value
        if (key === 'overview' && localized && Object.keys(localized).length > 0) result.localized = localized
    }
    return result
}

async function enrich(title: TmdbTitle): Promise<TmdbTitle> {
    const mediaType = title.type === 'series' ? 'tv' : 'movie'
    const needsDetails = LOCALIZE || !title.poster_url || !title.backdrop_url || !title.overview
    const [details, trailerUrl] = await Promise.all([
        needsDetails ? fetchDetails(title.tmdb_id, mediaType) : Promise.resolve(null),
        title.trailer_url ? Promise.resolve(null) : fetchTrailerUrl(title.tmdb_id, mediaType),
    ])

    let next = { ...title }
    if (details) {
        const text = extractTmdbLocalized(details)
        const backdropPath = typeof details.backdrop_path === 'string' ? details.backdrop_path : null
        if (LOCALIZE) {
            // Keep the existing value when TMDB has no English one (announced titles).
            if (text.poster_url) next.poster_url = text.poster_url
            if (text.overview) next.overview = text.overview
            next = withLocalized(next, text.localized)
        }
        else {
            if (!next.poster_url && text.poster_url) next.poster_url = text.poster_url
            if (!next.overview && text.overview) next.overview = text.overview
        }
        if (!next.backdrop_url && backdropPath) next.backdrop_url = `${TMDB_IMAGE}/w1280${backdropPath}`
    }
    if (trailerUrl && !next.trailer_url) next.trailer_url = trailerUrl
    return next
}

async function enrichFile(fileName: string, titles: TmdbTitle[]): Promise<void> {
    const result: TmdbTitle[] = []
    let enriched = 0
    for (const title of titles) {
        if (!title.tmdb_id) {
            result.push(title)
            continue
        }
        try {
            const next = await enrich(title)
            result.push(next)
            enriched++
            const languages = Object.keys(next.localized ?? {}).join(',')
            console.log(`✓ ${next.title} [${[next.poster_url ? 'P' : '', next.trailer_url ? 'T' : '', next.backdrop_url ? 'B' : '', languages ? `L:${languages}` : ''].filter(Boolean).join(' ')}]`)
            // TMDB rate limit: ~40 requests per 10 seconds.
            await new Promise(r => setTimeout(r, 350))
        }
        catch (e) {
            result.push(title)
            console.error(`✗ ${title.title}: ${e instanceof Error ? e.message : String(e)}`)
        }
    }

    const outPath = resolve(import.meta.dirname!, `../data/${fileName}`)
    writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n')
    console.log(`\nEnriched ${enriched}/${titles.length} titles → ${outPath}\n`)
}

async function main() {
    await enrichFile('mcu-titles.json', mcuTitlesJson as TmdbTitle[])
    await enrichFile('multiverse-titles.json', multiverseTitlesJson as TmdbTitle[])
}

main()
