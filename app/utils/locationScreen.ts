/**
 * The location screen (/location/<key>?from=<slug>, design section "LOCATIES ·
 * VANAF DE TITELPAGINA", rules uTVdg): which place a URL opens, whether its
 * name is locked for this viewer, the key the address bar must show, the
 * origin title and the switcher row. Pure; useLocationScreen adds the stores,
 * the router and the translations.
 */
import {
    isNameLocked,
    isOriginOf,
    locationRouteKey,
    resolveLocationKey,
    titleLocationChips,
    type CatalogLocation,
    type SpoilerViewer,
    type TitleLocationChip,
} from '#shared/catalog'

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
    /** "Verborgen plek 2": the number among the origin title's locked chips, else null. */
    hiddenIndex: number | null
    /** The origin title's chips; empty without an origin or with a single chip. */
    switcher: TitleLocationChip[]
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
        return { location: null, locked: false, canonicalKey: null, originSlug: null, hiddenIndex: null, switcher: [], backPath }
    }
    const locked = isNameLocked(location, input.viewer)
    // ?from= only counts when the place lists that title, so a crafted link cannot pair a title with a place.
    const originSlug = isOriginOf(input.from, location) && input.titleExists(input.from as string) ? input.from : null
    const chips = originSlug ? titleLocationChips(originSlug, input.locations, input.viewer) : []
    const own = chips.find(chip => chip.id === location.id)
    return {
        location,
        locked,
        canonicalKey: locationRouteKey(location, locked),
        originSlug,
        hiddenIndex: locked ? own?.hiddenIndex ?? null : null,
        switcher: chips.length > 1 ? chips : [],
        backPath: originSlug ? titlePath(originSlug) : TIMELINE_PATH,
    }
}

/** First value of a query param (vue-router gives string | null | array). */
export function firstQueryValue(value: unknown): string | null {
    const first = Array.isArray(value) ? value[0] : value
    return typeof first === 'string' && first.length > 0 ? first : null
}
