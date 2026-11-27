/**
 * "Start bij favoriete held" (favoriteCharacter in the pre-rebuild app): with
 * "Starten bij" on `hero` the 3D timeline opens at the hero's first title.
 * Hero names are proper names (like title names) and are not translated.
 */
import type { StartAt } from './view3d'

export interface FavoriteHero {
    slug: string
    name: string
    /** Title the 3D timeline opens at. */
    startSlug: string
}

export const FAVORITE_HEROES: readonly FavoriteHero[] = Object.freeze([
    { name: 'Iron Man', slug: 'iron-man', startSlug: 'iron-man' },
    { name: 'Captain America', slug: 'captain-america', startSlug: 'captain-america-the-first-avenger' },
    { name: 'Thor', slug: 'thor', startSlug: 'thor' },
    { name: 'Black Widow', slug: 'black-widow', startSlug: 'iron-man-2' },
    { name: 'Spider-Man', slug: 'spider-man', startSlug: 'spider-man-homecoming' },
    { name: 'Doctor Strange', slug: 'doctor-strange', startSlug: 'doctor-strange' },
    { name: 'Scarlet Witch', slug: 'scarlet-witch', startSlug: 'avengers-age-of-ultron' },
    { name: 'Black Panther', slug: 'black-panther', startSlug: 'black-panther' },
    { name: 'Guardians of the Galaxy', slug: 'guardians', startSlug: 'guardians-of-the-galaxy' },
    { name: 'Loki', slug: 'loki', startSlug: 'thor' },
    { name: 'Hulk', slug: 'hulk', startSlug: 'the-incredible-hulk' },
    { name: 'Hawkeye', slug: 'hawkeye', startSlug: 'thor' },
    { name: 'Ant-Man', slug: 'ant-man', startSlug: 'ant-man' },
    { name: 'Captain Marvel', slug: 'captain-marvel', startSlug: 'captain-marvel' },
    { name: 'Moon Knight', slug: 'moon-knight', startSlug: 'moon-knight' },
    { name: 'Ms. Marvel', slug: 'ms-marvel', startSlug: 'ms-marvel' },
    { name: 'Shang-Chi', slug: 'shang-chi', startSlug: 'shang-chi-and-the-legend-of-the-ten-rings' },
])

export interface StartOptions {
    startAt: StartAt
    favoriteHero: string | null
    /** Today's "Hier ben je". */
    hereSlug: string | null
    /** Last focused title in the 3D view (`loregeek:3d-last-title`). */
    lastSlug: string | null
}

/** Slug the chosen "Starten bij" option points at, before any fallback. */
function startTarget(slugs: readonly string[], options: StartOptions): string | null {
    switch (options.startAt) {
        case 'beginning':
            return slugs[0] ?? null
        case 'resume':
            return options.lastSlug
        case 'hero':
            return FAVORITE_HEROES.find(entry => entry.slug === options.favoriteHero)?.startSlug ?? null
        default:
            return options.hereSlug
    }
}

/**
 * Index the 3D timeline opens at ("Starten bij"): the chosen target when it
 * is in the current list, otherwise "Hier ben je", otherwise the first title.
 */
export function startIndex(slugs: readonly string[], options: StartOptions): number {
    const target = startTarget(slugs, options)
    const index = target ? slugs.indexOf(target) : -1
    if (index >= 0) return index
    const here = options.hereSlug ? slugs.indexOf(options.hereSlug) : -1
    return Math.max(0, here)
}
