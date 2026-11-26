/**
 * Location lists for Werelden (o782P / gdXg9) and Aarde (zsPX2 / f4RRnq):
 * the worlds in space (no parent) and the places on Earth (parent `earth`
 * with coordinates), both in story order.
 */
import type { Location, LocationType } from '#shared/schemas'
import { locations as allLocations } from '~/data/catalog'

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

/** Types shown as filters in Werelden, in the frame's order. */
export const WORLD_TYPES: readonly LocationType[] = ['planet', 'realm', 'dimension', 'construct']

export function countByLocationType(locations: readonly Pick<Location, 'type'>[]): Partial<Record<LocationType, number>> {
    const counts: Partial<Record<LocationType, number>> = {}
    for (const location of locations) counts[location.type] = (counts[location.type] ?? 0) + 1
    return counts
}

export function usePlanetMode() {
    const catalog = useCatalogStore()

    const worlds = computed(() => orderLocationsByChronology(allLocations.filter(l => l.parent_code === null), catalog.titles))
    const earthPlaces = computed(() =>
        orderLocationsByChronology(allLocations.filter(l => l.parent_code === 'earth' && l.lat != null && l.lng != null), catalog.titles),
    )
    const worldTypeCounts = computed(() => countByLocationType(worlds.value))

    function location(id: string | null | undefined): Location | null {
        return id ? allLocations.find(l => l.id === id) ?? null : null
    }

    return { worlds, earthPlaces, worldTypeCounts, location, all: allLocations }
}
