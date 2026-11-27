/**
 * Per-language poster and synopsis. A title's `poster_url` and `overview` are
 * the English defaults; `localized` holds the TMDB poster and synopsis for the
 * other interface languages, only where TMDB has one. The client swaps them in
 * for the active locale (stores/catalog.ts) and falls back to the default.
 *
 * In the client bundle the titles carry no `localized` (it would put all eight
 * languages in the entry chunk); the active language is loaded lazily as a
 * slug -> text map (scripts/lib/catalogLocalizedPlugin.ts) and passed as
 * `fallback`. A `localized` on the title itself (DB overlay) wins.
 */

/** Interface languages that can carry their own poster or synopsis (English is the default). */
export const LOCALIZED_TITLE_LOCALES = ['nl', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja'] as const
export type LocalizedTitleLocale = typeof LOCALIZED_TITLE_LOCALES[number]

export interface LocalizedTitleText {
    poster_url?: string
    overview?: string
}

export type TitleLocalized = Partial<Record<LocalizedTitleLocale, LocalizedTitleText>>

interface LocalizableTitle {
    poster_url?: string | null
    overview: string | null
    localized?: TitleLocalized
}

function isLocalizedLocale(locale: string): locale is LocalizedTitleLocale {
    return (LOCALIZED_TITLE_LOCALES as readonly string[]).includes(locale)
}

/** Poster and synopsis of one language per slug (the lazily loaded bundle). */
export type LocalizedTextsBySlug = Readonly<Record<string, LocalizedTitleText>>

/** The title with the poster and synopsis of `locale`; the same object when nothing changes. */
export function localizeTitle<T extends LocalizableTitle & { slug?: string }>(title: T, locale: string, fallback?: LocalizedTextsBySlug): T {
    if (!isLocalizedLocale(locale)) return title
    const text = title.localized?.[locale] ?? (title.slug ? fallback?.[title.slug] : undefined)
    if (!text?.poster_url && !text?.overview) return title
    return {
        ...title,
        poster_url: text.poster_url ?? title.poster_url,
        overview: text.overview ?? title.overview,
    }
}

export function localizeTitles<T extends LocalizableTitle & { slug?: string }>(titles: readonly T[], locale: string, fallback?: LocalizedTextsBySlug): T[] {
    return titles.map(title => localizeTitle(title, locale, fallback))
}
