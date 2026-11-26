/**
 * Positions of the posters in the 3D timeline (pure, no three.js). Two shapes
 * survive from the nine old layouts: a flat spiral and a rising helix. Both
 * keep the timeline order along one continuous path.
 */
import type { View3dShape } from './view3d'

export type Vec3 = [number, number, number]

/** Distance between neighbouring posters along the spiral. */
export const SPIRAL_SPACING = 4.6
const SPIRAL_START_RADIUS = 5
const SPIRAL_GROWTH_PER_RADIAN = 1.1

export const HELIX_RADIUS = 13
export const HELIX_HEIGHT = 28
const HELIX_TURNS = 2.5

/**
 * Spiral with constant arc-length steps: equal gaps between neighbours from
 * the centre outwards instead of cramming the inner turns.
 */
export function spiralPositions(count: number): Vec3[] {
    const positions: Vec3[] = []
    let angle = 0
    for (let i = 0; i < count; i++) {
        const r = SPIRAL_START_RADIUS + SPIRAL_GROWTH_PER_RADIAN * angle
        positions.push([Math.cos(angle) * r, Math.sin(angle * 0.9) * 1.2, Math.sin(angle) * r])
        angle += SPIRAL_SPACING / r
    }
    return positions
}

/** One helix strand whose height stays inside what the camera pitch clamp can see. */
export function helixPositions(count: number): Vec3[] {
    const positions: Vec3[] = []
    for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0
        const angle = t * Math.PI * 2 * HELIX_TURNS
        positions.push([Math.cos(angle) * HELIX_RADIUS, t * HELIX_HEIGHT - HELIX_HEIGHT / 2, Math.sin(angle) * HELIX_RADIUS])
    }
    return positions
}

export function timelinePositions(shape: View3dShape, count: number): Vec3[] {
    return shape === 'helix' ? helixPositions(count) : spiralPositions(count)
}

export interface Bounds {
    center: Vec3
    radius: number
}

/** Centre and radius of a set of positions (the overview shot frames this). */
export function boundsOf(positions: readonly Vec3[]): Bounds {
    if (positions.length === 0) return { center: [0, 0, 0], radius: 0 }
    const center: Vec3 = [0, 0, 0]
    for (const p of positions) {
        center[0] += p[0]
        center[1] += p[1]
        center[2] += p[2]
    }
    center[0] /= positions.length
    center[1] /= positions.length
    center[2] /= positions.length
    let radius = 0
    for (const p of positions) {
        radius = Math.max(radius, Math.hypot(p[0] - center[0], p[1] - center[1], p[2] - center[2]))
    }
    return { center, radius }
}

/** Camera distance that fits a sphere of `radius` in a vertical field of view (degrees). */
export function overviewDistance(radius: number, fovDegrees: number, min = 12, max = 60): number {
    const half = (fovDegrees / 2) * Math.PI / 180
    return Math.min(max, Math.max(min, (radius / Math.sin(half)) * 1.15))
}

/** Next focus index for prev/next and the snapped wheel, clamped to the list. */
export function stepIndex(index: number, delta: number, count: number): number {
    if (count <= 0) return 0
    return Math.max(0, Math.min(count - 1, index + delta))
}
