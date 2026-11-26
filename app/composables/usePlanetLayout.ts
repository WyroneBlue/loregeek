/**
 * Positions of the worlds in the Werelden scene (pure, no three.js): the nine
 * curated layouts of the pre-rebuild app (usePlanetLayout there). The default
 * is orbital rings with the busiest worlds in the middle. Positions are
 * [x, y, z] in scene units, one per location in the order of `locations`.
 */
import type { Location } from '#shared/schemas'
import type { Vec3 } from '~/utils/timelineLayout'
import type { WorldsLayout } from '~/utils/view3d'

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

/** Indices of `locations`, busiest world first (ties keep the input order). */
function byTitleCount(locations: readonly LayoutLocation[]): number[] {
    return locations
        .map((location, index) => ({ index, count: location.title_slugs.length }))
        .sort((a, b) => b.count - a.count || a.index - b.index)
        .map(entry => entry.index)
}

function galaxyLayout(locations: readonly LayoutLocation[]): Vec3[] {
    const order = byTitleCount(locations)
    const count = order.length
    const positions: Vec3[] = locations.map(() => [0, 0, 0])
    order.forEach((original, i) => {
        const t = i / (count - 1 || 1)
        const angle = t * Math.PI * 3 + ((i % 3) / 3) * Math.PI * 2
        const r = 1.5 + t * 26.5
        const y = Math.sin(angle * 0.7) * 2 * t + Math.sin(t * Math.PI * 6) * 0.45
        positions[original] = [Math.cos(angle) * r, y, Math.sin(angle) * r]
    })
    return positions
}

function spiralLayout(count: number): Vec3[] {
    return Array.from({ length: count }, (_, i): Vec3 => {
        const t = i / (count - 1 || 1)
        const angle = t * Math.PI * 7
        const r = 2 + t * 26
        return [Math.cos(angle) * r, Math.sin(t * Math.PI * 4) * 4 * t, Math.sin(angle) * r]
    })
}

function helixLayout(count: number): Vec3[] {
    return Array.from({ length: count }, (_, i): Vec3 => {
        const t = i / (count - 1 || 1)
        const angle = t * Math.PI * 6
        const strand = i % 2 === 0 ? 1 : -1
        return [Math.cos(angle) * 10 * strand, t * 30 - 15, Math.sin(angle) * 10 * strand]
    })
}

function gridLayout(count: number): Vec3[] {
    const cols = Math.max(1, Math.ceil(Math.sqrt(count * 1.5)))
    const rows = Math.ceil(count / cols)
    return Array.from({ length: count }, (_, i): Vec3 => {
        const col = i % cols
        const row = Math.floor(i / cols)
        return [col * 7 - ((cols - 1) * 7) / 2, Math.sin(col * 0.8) * Math.cos(row * 0.8) * 1.5, row * 7 - ((rows - 1) * 7) / 2]
    })
}

function sphereLayout(count: number): Vec3[] {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5))
    return Array.from({ length: count }, (_, i): Vec3 => {
        const y = count > 1 ? 1 - (i / (count - 1)) * 2 : 0
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y))
        const theta = goldenAngle * i
        return [Math.cos(theta) * radiusAtY * 18, y * 18, Math.sin(theta) * radiusAtY * 18]
    })
}

function ringLayout(count: number): Vec3[] {
    return Array.from({ length: count }, (_, i): Vec3 => {
        const angle = (i / count) * Math.PI * 2
        const r = 20 + Math.cos(angle * 5) * 1.5
        return [Math.cos(angle) * r, Math.sin(angle * 3) * 2.5, Math.sin(angle) * r]
    })
}

function zigzagLayout(count: number): Vec3[] {
    const startX = -((count - 1) * 4.5) / 2
    return Array.from({ length: count }, (_, i): Vec3 => {
        const progress = i / (count - 1 || 1)
        const side = i % 2 === 0 ? 1 : -1
        const wave = Math.sin(progress * Math.PI * 2) * 0.3
        return [startX + i * 4.5, side * (5 + wave * 2), Math.sin(progress * Math.PI) * -5]
    })
}

function vortexLayout(count: number): Vec3[] {
    return Array.from({ length: count }, (_, i): Vec3 => {
        const t = i / (count - 1 || 1)
        const angle = t * Math.PI * 10
        const r = 22 * (1 - t * 0.7) + Math.sin(t * Math.PI * 8) * 1.5 * (1 - t)
        return [Math.cos(angle) * r, t * 25 - 12.5, Math.sin(angle) * r]
    })
}

/** Positions for the chosen Werelden layout (one per location, input order). */
export function worldsLayoutPositions(layout: WorldsLayout, locations: readonly LayoutLocation[]): Vec3[] {
    const count = locations.length
    switch (layout) {
        case 'galaxy': return galaxyLayout(locations)
        case 'spiral': return spiralLayout(count)
        case 'helix': return helixLayout(count)
        case 'grid': return gridLayout(count)
        case 'sphere': return sphereLayout(count)
        case 'ring': return ringLayout(count)
        case 'zigzag': return zigzagLayout(count)
        case 'vortex': return vortexLayout(count)
        default: return orbitalLayout(locations)
    }
}
