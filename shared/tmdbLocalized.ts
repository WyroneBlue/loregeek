/**
 * Turns one TMDB details response into the English defaults plus the
 * per-language posters and synopses (shared/catalog/localized.ts). Used by the
 * admin enrich endpoint and scripts/enrich-tmdb.ts, so both pick the same way.
 * Pure: the caller does the request with TMDB_LOCALIZED_QUERY.
 */
import { LOCALIZED_TITLE_LOCALES, type LocalizedTitleLocale, type TitleLocalized } from './catalog/localized'

const POSTER_BASE = 'https://image.tmdb.org/t/p/w500'

/**
 * Query for `/movie/{id}` or `/tv/{id}`: English details, every translation
 * and the posters in the interface languages, in one request. `null` keeps
 * textless posters in the list (TMDB returns them as iso_639_1 null).
 */
export const TMDB_LOCALIZED_QUERY = {
    language: 'en-US',
    append_to_response: 'translations,images',
    include_image_language: ['en', ...LOCALIZED_TITLE_LOCALES, 'null'].join(','),
} as const

/** Region preferred when TMDB has several translations for one language. */
const PREFERRED_REGION: Record<LocalizedTitleLocale, string> = {
    nl: 'NL',
    es: 'ES',
    pt: 'BR',
    it: 'IT',
    tr: 'TR',
    ar: 'SA',
    zh: 'CN',
    ja: 'JP',
}

type Json = Record<string, unknown>

function record(value: unknown): Json {
    return typeof value === 'object' && value !== null ? value as Json : {}
}

function list(value: unknown): Json[] {
    return Array.isArray(value) ? value.map(record) : []
}

function text(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null
}

function num(value: unknown): number {
    return typeof value === 'number' ? value : 0
}

export function tmdbPosterUrl(path: string | null): string | null {
    return path ? `${POSTER_BASE}${path}` : null
}

/** Best-rated poster in `language`, else null. */
function bestPoster(posters: Json[], language: string): string | null {
    const candidates = posters
        .filter(poster => poster.iso_639_1 === language && text(poster.file_path))
        .sort((a, b) => num(b.vote_average) - num(a.vote_average) || num(b.vote_count) - num(a.vote_count))
    return candidates.length ? text(candidates[0]!.file_path) : null
}

/** Synopsis in `language`, preferring its main region. */
function translatedOverview(translations: Json[], language: LocalizedTitleLocale): string | null {
    const inLanguage = translations.filter(entry => entry.iso_639_1 === language && text(record(entry.data).overview))
    const preferred = inLanguage.find(entry => entry.iso_3166_1 === PREFERRED_REGION[language]) ?? inLanguage[0]
    return preferred ? text(record(preferred.data).overview) : null
}

export interface TmdbLocalizedText {
    /** English (or TMDB's default) poster. */
    poster_url: string | null
    /** English synopsis. */
    overview: string | null
    /** Only languages whose poster or synopsis differs from the English one. */
    localized: TitleLocalized
}

export function extractTmdbLocalized(details: unknown): TmdbLocalizedText {
    const data = record(details)
    const posterUrl = tmdbPosterUrl(text(data.poster_path))
    const overview = text(data.overview)
    const posters = list(record(data.images).posters)
    const translations = list(record(data.translations).translations)

    const localized: TitleLocalized = {}
    for (const locale of LOCALIZED_TITLE_LOCALES) {
        const poster = tmdbPosterUrl(bestPoster(posters, locale))
        const synopsis = translatedOverview(translations, locale)
        const entry: { poster_url?: string, overview?: string } = {}
        if (poster && poster !== posterUrl) entry.poster_url = poster
        if (synopsis && synopsis !== overview) entry.overview = synopsis
        if (entry.poster_url || entry.overview) localized[locale] = entry
    }
    return { poster_url: posterUrl, overview, localized }
}
