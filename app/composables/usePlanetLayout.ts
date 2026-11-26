/**
 * Positions of the worlds in the Werelden scene (pure, no three.js). One
 * layout survives from the 25 old ones: orbital rings, busiest worlds in the
 * middle. Positions are [x, y, z] in scene units.
 */
import type { Location } from '#shared/schemas'
import type { Vec3 } from '~/utils/timelineLayout'

type LayoutLocation = Pick<Location, 'id' | 'title_slugs'>

/** Ring sizes from the centre outwards; extra worlds go to further rings of 14. */
export const ORBITAL_RINGS: ReadonlyArray<{ count: number, radius: number }> = [
    { count: 1, radius: 0 },
    { count: 5, radius: 8 },
    { count: 8, radius: 16 },
    { count: 14, radius: 25 },
]

function ringAt(index: number): { count: number, radius: number } {
    const ring = ORBITAL_RINGS[index]
    if (ring) return ring
    const extra = index - ORBITAL_RINGS.length + 1
    return { count: 14, radius: 25 + extra * 9 }
}

/**
 * Orbital rings: worlds with the most titles sit closest to the centre.
 * Returns one position per location, in the order of `locations`.
 */
export function orbitalLayout(locations: readonly LayoutLocation[]): Vec3[] {
    const sorted = locations
        .map((location, index) => ({ index, count: location.title_slugs.length }))
        .sort((a, b) => b.count - a.count || a.index - b.index)
    const positions: Vec3[] = locations.map(() => [0, 0, 0])
    let placed = 0
    for (let ringIndex = 0; placed < sorted.length; ringIndex++) {
        const ring = ringAt(ringIndex)
        for (let i = 0; i < ring.count && placed < sorted.length; i++) {
            const entry = sorted[placed]
            if (!entry) break
            const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.1
            positions[entry.index] = [Math.cos(angle) * ring.radius, Math.sin(angle * 2) * ring.radius * 0.08, Math.sin(angle) * ring.radius]
            placed++
        }
    }
    return positions
}
