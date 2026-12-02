/**
 * TMDB access. Credentials are server-only: runtimeConfig.tmdbReadToken (v4
 * read access token, sent as `Authorization: Bearer`, preferred) or
 * runtimeConfig.tmdbApiKey (v3 key, `api_key` query parameter, fallback).
 * The client only ever talks to /api/tmdb/*. Errors never carry the request
 * URL, so a v3 key in the query string cannot end up in a log.
 */
import { extractTmdbLocalized, TMDB_LOCALIZED_QUERY } from '../../shared/tmdbLocalized'
import { codedError, serverFailure } from './errors'
import { isCatalogTmdbTitle } from './tmdbCatalog'

const TMDB_BASE_URL = 'https://api.themoviedb.org/3'
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p'

/** Cast names shown on the title page ("Met"). */
const CAST_LIMIT = 5
/** Cast members with photo and role (CastList). */
const PEOPLE_LIMIT = 10
/** A TMDB image path ("/abc123.jpg"); anything else is dropped, never put in a URL. */
const PROFILE_PATH = /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/
/** Directors shown in the facts ("Regie"). */
const DIRECTOR_LIMIT = 2

export type TmdbTitleType = 'movie' | 'series'

export interface TmdbCredentials {
    readToken?: string
    apiKey?: string
}

/** How a TMDB request authenticates: a Bearer header (preferred) or the api_key query parameter. */
export function tmdbAuth(credentials: TmdbCredentials): { headers: Record<string, string>, query: Record<string, string> } | null {
    if (credentials.readToken) return { headers: { Authorization: `Bearer ${credentials.readToken}` }, query: {} }
    if (credentials.apiKey) return { headers: {}, query: { api_key: credentials.apiKey } }
    return null
}

/** A TMDB failure with only the path and status (no URL, no query, no key). */
export class TmdbRequestError extends Error {
    constructor(readonly path: string, readonly status: number | null) {
        super(`TMDB request ${path} failed${status ? ` (${status})` : ''}`)
        this.name = 'TmdbRequestError'
    }
}

/** Route params shared by the /api/tmdb/[tmdbId]/* handlers; only catalogue titles pass. */
export function readTmdbParams(event: Parameters<typeof getRouterParam>[0]) {
    const tmdbId = Number(getRouterParam(event, 'tmdbId'))
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
        throw createError({ statusCode: 400, message: 'Invalid tmdbId' })
    }
    const query = getQuery(event)
    const type: TmdbTitleType = query.type === 'series' ? 'series' : 'movie'
    const seasonNumber = Number(query.season)
    const season = type === 'series' && Number.isInteger(seasonNumber) && seasonNumber > 0 ? seasonNumber : null
    if (!isCatalogTmdbTitle(tmdbId, type, season)) {
        throw codedError(404, 'tmdb_title_unknown', 'Unknown title')
    }
    return { tmdbId, type, season }
}

async function tmdbFetch<T>(path: string, query: Record<string, string> = {}): Promise<T> {
    const config = useRuntimeConfig()
    const auth = tmdbAuth({ readToken: config.tmdbReadToken as string | undefined, apiKey: config.tmdbApiKey as string | undefined })
    if (!auth) throw serverFailure('tmdb', 'no TMDB_READ_TOKEN or TMDB_API_KEY configured')
    try {
        return await $fetch<T>(`${TMDB_BASE_URL}${path}`, { headers: auth.headers, query: { ...query, ...auth.query } })
    }
    catch (error) {
        const status = typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : null
        throw new TmdbRequestError(path, status)
    }
}

type Json = Record<string, unknown>

function record(value: unknown): Json {
    return typeof value === 'object' && value !== null ? value as Json : {}
}

function list(value: unknown): unknown[] {
    return Array.isArray(value) ? value : []
}

/**
 * Details for enrichment: English poster and synopsis as the defaults, plus
 * the posters and synopses of the other interface languages (`localized`).
 */
export async function fetchTmdbTitle(tmdbId: number, type: TmdbTitleType) {
    const mediaType = type === 'series' ? 'tv' : 'movie'
    const data = await tmdbFetch<Json>(`/${mediaType}/${tmdbId}`, {
        ...TMDB_LOCALIZED_QUERY,
        append_to_response: `credits,${TMDB_LOCALIZED_QUERY.append_to_response}`,
    })
    const text = extractTmdbLocalized(data)

    return {
        poster_url: text.poster_url,
        backdrop_path: typeof data.backdrop_path === 'string' ? data.backdrop_path : null,
        overview: text.overview,
        localized: text.localized,
        runtime: type === 'movie' && typeof data.runtime === 'number' ? data.runtime : null,
        cast: list(record(data.credits).cast).slice(0, 15).map((entry) => {
            const person = record(entry)
            return { name: person.name, character: person.character, profile_path: person.profile_path }
        }),
    }
}

interface TmdbPerson {
    name?: unknown
    job?: unknown
}

function names(people: unknown, limit: number, job?: string): string[] {
    if (!Array.isArray(people)) return []
    const result: string[] = []
    for (const person of people as TmdbPerson[]) {
        if (job !== undefined && person?.job !== job) continue
        if (typeof person?.name !== 'string' || !person.name.trim()) continue
        if (!result.includes(person.name)) result.push(person.name)
        if (result.length >= limit) break
    }
    return result
}

export interface TmdbCastMember {
    name: string
    character: string | null
    /** TMDB profile image path, validated (see PROFILE_PATH). */
    profile_path: string | null
}

/** Billed cast with role and photo, in TMDB order, without duplicate names. */
export function castMembers(people: unknown, limit = PEOPLE_LIMIT): TmdbCastMember[] {
    const result: TmdbCastMember[] = []
    for (const entry of list(people)) {
        const person = record(entry)
        const name = typeof person.name === 'string' ? person.name.trim() : ''
        if (!name || result.some(member => member.name === name)) continue
        const character = typeof person.character === 'string' && person.character.trim() ? person.character.trim() : null
        const path = typeof person.profile_path === 'string' && PROFILE_PATH.test(person.profile_path) ? person.profile_path : null
        result.push({ name, character, profile_path: path })
        if (result.length >= limit) break
    }
    return result
}

export interface TmdbCredits {
    directors: string[]
    cast: string[]
    /** The cast with role and photo (up to 10). */
    people: TmdbCastMember[]
    /** Episodes in the season (series with a season number), else null. */
    episodeCount: number | null
}

/**
 * Director(s) and main cast from TMDB credits (there is no director field in
 * the data). Series seasons use the season endpoint: directors of its
 * episodes, the season cast and the episode count; a series without a season
 * uses its creators.
 */
export async function fetchTmdbCredits(tmdbId: number, type: TmdbTitleType, season: number | null): Promise<TmdbCredits> {
    if (type === 'movie') {
        const data = await tmdbFetch<Json>(`/movie/${tmdbId}/credits`)
        return { directors: names(data.crew, DIRECTOR_LIMIT, 'Director'), cast: names(data.cast, CAST_LIMIT), people: castMembers(data.cast), episodeCount: null }
    }
    if (season !== null) {
        const data = await tmdbFetch<Json>(`/tv/${tmdbId}/season/${season}`, { append_to_response: 'credits' })
        const episodes = list(data.episodes)
        const crew = episodes.flatMap(episode => list(record(episode).crew))
        return {
            directors: names(crew, DIRECTOR_LIMIT, 'Director'),
            cast: names(record(data.credits).cast, CAST_LIMIT),
            people: castMembers(record(data.credits).cast),
            episodeCount: episodes.length || null,
        }
    }
    const data = await tmdbFetch<Json>(`/tv/${tmdbId}`, { append_to_response: 'credits' })
    return {
        directors: names(data.created_by, DIRECTOR_LIMIT),
        cast: names(record(data.credits).cast, CAST_LIMIT),
        people: castMembers(record(data.credits).cast),
        episodeCount: typeof data.number_of_episodes === 'number' ? data.number_of_episodes : null,
    }
}

/** Raw video list (unfiltered); callers apply filterTrailerVideos. */
export async function fetchTmdbVideos(tmdbId: number, type: TmdbTitleType): Promise<unknown> {
    const mediaType = type === 'series' ? 'tv' : 'movie'
    const data = await tmdbFetch<Json>(`/${mediaType}/${tmdbId}/videos`)
    return data.results
}

export function backdropUrl(path: string | null, size = 'w1280'): string | null {
    if (!path) return null
    return `${TMDB_IMAGE_BASE}/${size}${path}`
}
