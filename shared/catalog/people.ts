import { compareByRelease, type OrderedTitle } from './order'

/**
 * Characters and teams as timeline filters. The catalogue writes the same
 * person in more than one way ("Sam Wilson / Falcon", "Sam Wilson / Captain
 * America", "Kingpin / Wilson Fisk" next to "Wilson Fisk / Kingpin"), so a
 * filter value is a canonical key, not the raw string. Characters and teams
 * are overlay fields: admin edits reach them, so keys are derived at runtime.
 */

export type PeopleKind = 'characters' | 'teams'

export interface PeopleTitle extends OrderedTitle {
    characters: readonly string[]
    teams: readonly string[]
}

/** Names that are written the other way round elsewhere in the catalogue. */
const CHARACTER_ALIASES: Readonly<Record<string, string>> = {
    'kingpin': 'wilson fisk',
    'punisher': 'frank castle',
    'x-23': 'laura',
}

const TEAM_ALIASES: Readonly<Record<string, string>> = {
    wakanda: 'wakandans',
}

function normalise(text: string): string {
    return text.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase()
}

/** "Peter Parker / Spider-Man" and "Peter Parker" share the key "peter parker". */
export function characterKey(raw: string): string {
    const person = normalise(raw.split(' / ')[0] ?? raw)
    return CHARACTER_ALIASES[person] ?? person
}

export function teamKey(raw: string): string {
    const team = normalise(raw)
    return TEAM_ALIASES[team] ?? team
}

export function peopleKey(kind: PeopleKind, raw: string): string {
    return kind === 'characters' ? characterKey(raw) : teamKey(raw)
}

export function peopleKeysOf(title: Pick<PeopleTitle, PeopleKind>, kind: PeopleKind): Set<string> {
    return new Set(title[kind].map(raw => peopleKey(kind, raw)))
}

export interface PeopleOption {
    key: string
    /** The most common spelling among the titles the viewer may see. */
    label: string
}

/**
 * Filter options from the titles the viewer may see. A name that only occurs
 * in titles they may not see yet is never offered, and the label is chosen
 * from visible titles too, so "Sam Wilson / Captain America" cannot leak
 * through a label. Sorted by label.
 */
export function peopleOptions(titles: readonly Pick<PeopleTitle, 'slug' | PeopleKind>[], kind: PeopleKind, allowed: (slug: string) => boolean, locale = 'en'): PeopleOption[] {
    const spellings = new Map<string, Map<string, number>>()
    for (const title of titles) {
        if (!allowed(title.slug)) continue
        for (const raw of title[kind]) {
            const key = peopleKey(kind, raw)
            const counts = spellings.get(key) ?? new Map<string, number>()
            counts.set(raw, (counts.get(raw) ?? 0) + 1)
            spellings.set(key, counts)
        }
    }
    const options = [...spellings].map(([key, counts]) => {
        const label = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0]
        return { key, label }
    })
    return options.sort((a, b) => a.label.localeCompare(b.label, locale))
}

export interface PeopleViewer {
    spoilerFilterOn: boolean
    watched: ReadonlySet<string>
    /** The "Hier ben je" title, if any. */
    here: OrderedTitle | null
}

/**
 * Which titles a character or team filter may show or draw names from. A later
 * unwatched title that matches "Loki" reveals that Loki returns, so with the
 * spoiler filter on only watched titles, the "Hier ben je" title and titles
 * released before it qualify (same rule as "Zelfde personages"). Without a
 * "Hier ben je" title only watched titles do. With the filter off, all do.
 */
export function peopleAllowed(viewer: PeopleViewer): (title: OrderedTitle) => boolean {
    return (title) => {
        if (!viewer.spoilerFilterOn || viewer.watched.has(title.slug)) return true
        if (!viewer.here) return false
        return title.slug === viewer.here.slug || compareByRelease(title, viewer.here) < 0
    }
}
