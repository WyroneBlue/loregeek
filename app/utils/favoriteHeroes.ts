/**
 * "Start bij favoriete held" (favoriteCharacter in the pre-rebuild app): the
 * 3D timeline opens at the hero's first title instead of "Hier ben je".
 * Hero names are proper names (like title names) and are not translated.
 */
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

/**
 * Index the 3D timeline opens at: the favourite hero's first title when it is
 * in the current list, otherwise "Hier ben je", otherwise the first title.
 */
export function startIndex(slugs: readonly string[], favoriteHero: string | null, hereSlug: string | null): number {
    const hero = favoriteHero ? FAVORITE_HEROES.find(entry => entry.slug === favoriteHero) : undefined
    if (hero) {
        const index = slugs.indexOf(hero.startSlug)
        if (index >= 0) return index
    }
    const here = hereSlug ? slugs.indexOf(hereSlug) : -1
    return Math.max(0, here)
}
