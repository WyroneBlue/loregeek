/**
 * Per-language poster and synopsis. A title's `poster_url` and `overview` are
 * the English defaults; `localized` holds the TMDB poster and synopsis for the
 * other interface languages, only where TMDB has one. The client swaps them in
 * for the active locale (stores/catalog.ts) and falls back to the default.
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

/** The title with the poster and synopsis of `locale`; the same object when nothing changes. */
export function localizeTitle<T extends LocalizableTitle>(title: T, locale: string): T {
    if (!title.localized || !isLocalizedLocale(locale)) return title
    const text = title.localized[locale]
    if (!text?.poster_url && !text?.overview) return title
    return {
        ...title,
        poster_url: text.poster_url ?? title.poster_url,
        overview: text.overview ?? title.overview,
    }
}

export function localizeTitles<T extends LocalizableTitle>(titles: readonly T[], locale: string): T[] {
    return titles.map(title => localizeTitle(title, locale))
}
