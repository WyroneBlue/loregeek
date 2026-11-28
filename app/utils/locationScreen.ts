/**
 * The location screen (/location/<key>?from=<slug>, design section "LOCATIES ·
 * VANAF DE TITELPAGINA", rules uTVdg): which place a URL opens, whether its
 * name is locked for this viewer, the key the address bar must show, the
 * origin title and the switcher row. Pure; useLocationScreen adds the stores,
 * the router and the translations.
 */
import {
    EARTH_ID,
    isNameLocked,
    isOnEarth,
    isOriginOf,
    locationRouteKey,
    resolveLocationKey,
    titleLocationChips,
    type CatalogLocation,
    type SpoilerViewer,
    type TitleLocationChip,
} from '#shared/catalog'
import type { Location } from '#shared/schemas'

export interface LocationScreenInput<T extends CatalogLocation> {
    /** The :code route param: an id or a neutral alias. */
    key: string
    /** The ?from= query value, as typed in the URL (may be anything). */
    from: string | null
    locations: readonly T[]
    viewer: SpoilerViewer
    /** True when /title/<slug> exists (a catalogue title). */
    titleExists: (slug: string) => boolean
}

export interface LocationScreenState<T extends CatalogLocation> {
    /** Null for an unknown key. */
    location: T | null
    /** The name lock holds for this viewer ("Toch tonen" does not lift it). */
    locked: boolean
    /** The key the address bar must show; null for an unknown key. */
    canonicalKey: string | null
    /** ?from= when it is a title of this place (isOriginOf), else null. */
    originSlug: string | null
    /**
     * The title Back leads to and whose places the switcher shows: the origin
     * title, or on the globe also ?from= when that title has a place on Earth
     * (a pin switch keeps ?from=, and Back must still reach the title).
     */
    backSlug: string | null
    /** "Verborgen plek 2": the number among the origin title's locked chips, else null. */
    hiddenIndex: number | null
    /** The origin title's chips; empty without an origin or with a single chip. */
    switcher: TitleLocationChip[]
    /** Every chip of the title Back leads to (also a single one): the start panel and the island's previous/next. */
    chips: TitleLocationChip[]
    /** Back: the origin title, else the timeline. */
    backPath: string
}

const TIMELINE_PATH = '/timeline'

export function titlePath(slug: string): string {
    return `/title/${encodeURIComponent(slug)}`
}

/** The route of a location screen, keeping the origin title in ?from=. */
export function locationScreenRoute(key: string, from: string | null): { path: string, query: Record<string, string> } {
    return { path: `/location/${encodeURIComponent(key)}`, query: from ? { from } : {} }
}

export function locationScreenState<T extends CatalogLocation>(input: LocationScreenInput<T>): LocationScreenState<T> {
    const location = resolveLocationKey(input.key, input.locations)
    if (!location) {
        // Unknown place: the only way out is the title the link came from, if it exists.
        const backPath = input.from && input.titleExists(input.from) ? titlePath(input.from) : TIMELINE_PATH
        return { location: null, locked: false, canonicalKey: null, originSlug: null, backSlug: null, hiddenIndex: null, switcher: [], chips: [], backPath }
    }
    const locked = isNameLocked(location, input.viewer)
    // ?from= only counts when the place lists that title, so a crafted link cannot pair a title with a place.
    const originSlug = isOriginOf(input.from, location) && input.titleExists(input.from as string) ? input.from : null
    const backSlug = originSlug ?? (isOnEarth(location) && titleIsOnEarth(input.from, input.locations) && input.titleExists(input.from as string) ? input.from : null)
    const chips = backSlug ? titleLocationChips(backSlug, input.locations, input.viewer) : []
    const own = chips.find(chip => chip.id === location.id)
    return {
        location,
        locked,
        canonicalKey: locationRouteKey(location, locked),
        originSlug,
        backSlug,
        hiddenIndex: locked ? own?.hiddenIndex ?? null : null,
        switcher: chips.length > 1 ? chips : [],
        chips,
        backPath: backSlug ? titlePath(backSlug) : TIMELINE_PATH,
    }
}

/** True when the title plays somewhere on the globe (Earth itself or a pin). */
function titleIsOnEarth(slug: string | null, locations: readonly CatalogLocation[]): boolean {
    return slug !== null && locations.some(location => isOnEarth(location) && location.title_slugs.includes(slug))
}

/**
 * The name a place shows (chip, switcher, panel heading, tab title, place
 * list): Earth in the viewer's language, every other place as in the data.
 * Callers mask a locked name before they get here.
 */
export function locationLabel(location: Pick<Location, 'id' | 'name'>, t: (key: string) => string): string {
    return location.id === EARTH_ID ? t('location.onEarth') : location.name
}

/**
 * Page key of /location/<key> (definePageMeta): every place on the globe
 * shares one key, so a pin switch keeps the globe mounted and the camera
 * flies; any other place remounts the screen, as before.
 */
export function locationPageKey(key: string, locations: readonly CatalogLocation[]): string {
    const location = resolveLocationKey(key, locations)
    return location && isOnEarth(location) ? 'location:earth' : `location:${key}`
}

/** First value of a query param (vue-router gives string | null | array). */
export function firstQueryValue(value: unknown): string | null {
    const first = Array.isArray(value) ? value[0] : value
    return typeof first === 'string' && first.length > 0 ? first : null
}

interface ChronoTitle {
    slug: string
    chronology_index: number
}

/**
 * Story order: each location sorts by the earliest title that plays there, so
 * stepping through them walks the timeline (Earth/Iron Man, Asgard/Thor, ...).
 * Locations without known titles keep their relative order at the end.
 */
export function orderLocationsByChronology<T extends Pick<Location, 'title_slugs'>>(
    locations: readonly T[],
    titles: readonly ChronoTitle[],
): T[] {
    const chronoBySlug = new Map(titles.map(title => [title.slug, title.chronology_index]))
    const first = (location: T) => {
        let min = Infinity
        for (const slug of location.title_slugs) {
            const chrono = chronoBySlug.get(slug)
            if (chrono !== undefined && chrono < min) min = chrono
        }
        return min
    }
    return locations
        .map((location, index) => ({ location, index, key: first(location) }))
        .sort((a, b) => (a.key !== b.key ? a.key - b.key : a.index - b.index))
        .map(entry => entry.location)
}
