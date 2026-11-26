/**
 * Old title slugs that the phase 1 dedup merged into the multiverse rows
 * (docs/build-plan.md section 4, data steps). Links and bookmarks to
 * /title/<old> keep working through app/middleware/old-slugs.global.ts.
 */
export const OLD_SLUG_REDIRECTS: Readonly<Record<string, string>> = {
    // Fox
    'x-men-fox': 'x-men',
    'x2-x-men-united-fox': 'x2-x-men-united',
    'x-men-the-last-stand-fox': 'x-men-the-last-stand',
    'x-men-origins-wolverine-fox': 'x-men-origins-wolverine',
    'x-men-first-class-fox': 'x-men-first-class',
    'the-wolverine-fox': 'the-wolverine',
    'x-men-days-of-future-past': 'x-men-days-of-future-past-fox',
    'deadpool': 'deadpool-fox',
    'x-men-apocalypse-fox': 'x-men-apocalypse',
    'logan': 'logan-fox',
    'deadpool-2': 'deadpool-2-fox',
    'dark-phoenix-fox': 'dark-phoenix',
    'the-new-mutants-fox': 'the-new-mutants',
    // Sony
    'venom': 'venom-sony',
    'venom-let-there-be-carnage': 'venom-let-there-be-carnage-sony',
    'morbius': 'morbius-sony',
    'madame-web': 'madame-web-sony',
    'venom-the-last-dance': 'venom-the-last-dance-sony',
}

/** The current slug for a renamed title, or null when the slug was never renamed. */
export function resolveOldSlug(slug: string): string | null {
    return Object.hasOwn(OLD_SLUG_REDIRECTS, slug) ? OLD_SLUG_REDIRECTS[slug]! : null
}

const TITLE_PATH = /^\/title\/([^/?#]+)\/?$/

/** "/title/logan" -> "/title/logan-fox"; null when the path needs no redirect. */
export function titleRedirectPath(path: string): string | null {
    const match = TITLE_PATH.exec(path)
    if (!match) return null
    const next = resolveOldSlug(decodeURIComponent(match[1]!))
    return next ? `/title/${next}` : null
}
