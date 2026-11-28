/**
 * Locations reached from a title page (design section "LOCATIES · VANAF DE
 * TITELPAGINA", rules in uTVdg): which chips a title shows, the name lock for
 * places whose name gives the story away, the neutral URL key while locked,
 * and which travel effect a place gets. Pure functions; the data is
 * data/locations.json (shared/schemas/location.ts).
 */
import type { Location, LocationTransitionPreset, LocationType } from '../schemas/location'
import type { SpoilerViewer } from './spoilers'

/** The fields these helpers read. */
export type CatalogLocation = Pick<Location, 'id' | 'type' | 'parent_code' | 'title_slugs' | 'spoiler_after_slug' | 'name_spoiler' | 'transition_preset'>

export const EARTH_ID = 'earth'

/** A place on the Earth globe (a pin), or Earth itself. */
export function isOnEarth(location: Pick<Location, 'id' | 'parent_code'>): boolean {
    return location.id === EARTH_ID || location.parent_code === EARTH_ID
}

/**
 * The locations of a title in data order. The plain "Earth" chip only shows
 * when the title has no specific place on Earth: a pin already opens the globe.
 */
export function locationsForTitle<T extends CatalogLocation>(slug: string, locations: readonly T[]): T[] {
    const own = locations.filter(location => location.title_slugs.includes(slug))
    const hasPin = own.some(location => location.parent_code === EARTH_ID)
    return hasPin ? own.filter(location => location.id !== EARTH_ID) : own
}

/**
 * The name lock (uTVdg rule 9): a place marked name_spoiler shows as
 * "Verborgen plek" while its spoiler title is unwatched and the spoiler
 * filter is on. "Toch tonen" is a per-visit reveal on top of this, not part of it.
 */
export function isNameLocked(location: Pick<Location, 'name_spoiler' | 'spoiler_after_slug'>, viewer: SpoilerViewer): boolean {
    if (location.name_spoiler !== true) return false
    if (!viewer.spoilerFilterOn) return false
    if (location.spoiler_after_slug === null) return false
    return !viewer.watched.has(location.spoiler_after_slug)
}

const ALIAS_PREFIX = 'hidden-'

/**
 * Opaque, stable URL key for a locked place, so neither the address bar nor
 * the history shows the name or the id (/location/hidden-1x9k2a). FNV-1a over
 * the id; the unit test checks that all aliases are unique.
 */
export function locationAlias(id: string): string {
    let hash = 0x811C9DC5
    for (let i = 0; i < id.length; i++) {
        hash ^= id.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193) >>> 0
    }
    return `${ALIAS_PREFIX}${hash.toString(36)}`
}

/** The key in /location/<key>: the alias while the name is locked, else the id. */
export function locationRouteKey(location: Pick<Location, 'id'>, locked: boolean): string {
    return locked ? locationAlias(location.id) : location.id
}

/** Finds the location for a route key (an id or an alias); null when unknown. */
export function resolveLocationKey<T extends Pick<Location, 'id'>>(key: string, locations: readonly T[]): T | null {
    const byId = locations.find(location => location.id === key)
    if (byId) return byId
    if (!key.startsWith(ALIAS_PREFIX)) return null
    return locations.find(location => locationAlias(location.id) === key) ?? null
}

export interface TitleLocationChip {
    id: string
    /** Route key: the alias while locked. */
    key: string
    kind: 'place' | 'locked'
    /** "Verborgen plek 1/2": the number when a title has two or more locked chips, else null. */
    hiddenIndex: number | null
    /** A pin on the Earth globe (shown with a muted "op aarde"). */
    onEarth: boolean
}

/** The chips of a title's Locations block and of the switcher row. */
export function titleLocationChips(slug: string, locations: readonly CatalogLocation[], viewer: SpoilerViewer): TitleLocationChip[] {
    const own = locationsForTitle(slug, locations)
    const lockedCount = own.filter(location => isNameLocked(location, viewer)).length
    let lockedSeen = 0
    return own.map((location) => {
        const locked = isNameLocked(location, viewer)
        if (locked) lockedSeen++
        return {
            id: location.id,
            key: locationRouteKey(location, locked),
            kind: locked ? 'locked' : 'place',
            hiddenIndex: locked && lockedCount > 1 ? lockedSeen : null,
            onEarth: location.parent_code === EARTH_ID,
        }
    })
}

/** True when the location lists the title, so ?from= may count as its origin. */
export function isOriginOf(fromSlug: string | null | undefined, location: Pick<Location, 'title_slugs'>): boolean {
    return typeof fromSlug === 'string' && location.title_slugs.includes(fromSlug)
}

/** Types whose places have a default travel effect (design F9pCA). Regions are on Earth. */
export type LocationTypeDefault = Exclude<LocationType, 'region'>

/** The travel effect: none while locked, the signature preset, or the default of the type. */
export type LocationTravelEffect = LocationTransitionPreset | LocationTypeDefault | 'none'

export function transitionPresetFor(location: CatalogLocation, locked: boolean): LocationTravelEffect {
    if (locked) return 'none'
    if (isOnEarth(location)) return 'earth'
    if (location.transition_preset) return location.transition_preset
    return location.type === 'region' ? 'planet' : location.type
}
