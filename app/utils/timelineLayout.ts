/**
 * Positions of the posters in the 3D timeline (pure, no three.js): the nine
 * layouts of the pre-rebuild app (UniverseScene computePositions there). Every
 * layout keeps the timeline order; "phase" groups the posters per phase in arcs.
 */
import type { PhaseLabel } from '#shared/schemas'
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

/** Galaxy: three arms, each a contiguous run of the timeline, denser outwards. */
export function galaxyPositions(count: number): Vec3[] {
    const arms = 3
    const perArm = Math.ceil(count / arms)
    const positions: Vec3[] = []
    for (let i = 0; i < count; i++) {
        const arm = Math.floor(i / perArm)
        const k = i - arm * perArm
        const t = k / (perArm - 1 || 1)
        const angle = (arm / arms) * Math.PI * 2 + t * Math.PI * 1.7
        const r = 6 + Math.sqrt(t) * 32
        const y = Math.sin(i * 2.7) * 1.2 * (1 - t) + Math.sin(angle) * 1.5 * t
        positions.push([Math.cos(angle) * r, y, Math.sin(angle) * r])
    }
    return positions
}

export function gridPositions(count: number): Vec3[] {
    const cols = Math.max(1, Math.ceil(Math.sqrt(count * 1.5)))
    const rows = Math.ceil(count / cols)
    const totalW = (cols - 1) * 5
    const totalD = (rows - 1) * 6
    const positions: Vec3[] = []
    for (let i = 0; i < count; i++) {
        const col = i % cols
        const row = Math.floor(i / cols)
        positions.push([col * 5 - totalW / 2, Math.sin(col * 0.8) * Math.cos(row * 0.8) * 1.5, row * 6 - totalD / 2])
    }
    return positions
}

export const SPHERE_RADIUS = 22

/** Golden-angle points on a sphere, from the top down. */
export function spherePositions(count: number): Vec3[] {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5))
    const positions: Vec3[] = []
    for (let i = 0; i < count; i++) {
        const y = count > 1 ? 1 - (i / (count - 1)) * 2 : 0
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y))
        const theta = goldenAngle * i
        positions.push([Math.cos(theta) * radiusAtY * SPHERE_RADIUS, y * SPHERE_RADIUS, Math.sin(theta) * radiusAtY * SPHERE_RADIUS])
    }
    return positions
}

export const RING_RADIUS = 25

export function ringPositions(count: number): Vec3[] {
    const positions: Vec3[] = []
    for (let i = 0; i < count; i++) {
        const angle = count > 0 ? (i / count) * Math.PI * 2 : 0
        const r = RING_RADIUS + Math.cos(angle * 5) * 2
        positions.push([Math.cos(angle) * r, Math.sin(angle * 3) * 3, Math.sin(angle) * r])
    }
    return positions
}

export const ZIGZAG_SPACING = 4.5

/** Left to right, alternating up and down, bowed backwards in the middle. */
export function zigzagPositions(count: number): Vec3[] {
    const startX = -((count - 1) * ZIGZAG_SPACING) / 2
    const positions: Vec3[] = []
    for (let i = 0; i < count; i++) {
        const progress = count > 1 ? i / (count - 1) : 0.5
        positions.push([startX + i * ZIGZAG_SPACING, (i % 2 === 0 ? 1 : -1) * 4, Math.sin(progress * Math.PI) * -6])
    }
    return positions
}

/** A funnel that narrows and rises: early titles on the wide rim. */
export function vortexPositions(count: number): Vec3[] {
    const positions: Vec3[] = []
    for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0
        const angle = t * Math.PI * 2 * 5
        const r = 28 * (1 - t * 0.7) + Math.sin(t * Math.PI * 8) * 1.5 * (1 - t)
        positions.push([Math.cos(angle) * r, t * 30 - 15, Math.sin(angle) * r])
    }
    return positions
}

interface PhaseCluster { center: Vec3, arcRadius: number, arcAngle: number, yOffset: number }

/** Cluster per phase (the old "Phase Clusters" layout); titles without a phase share one cluster. */
export const PHASE_CLUSTERS: Readonly<Record<PhaseLabel | 'none', PhaseCluster>> = {
    'Phase 1': { center: [0, 0, 0], arcRadius: 12, arcAngle: Math.PI * 0.6, yOffset: 0 },
    'Phase 2': { center: [25, 3, -8], arcRadius: 10, arcAngle: Math.PI * 0.5, yOffset: 3 },
    'Phase 3': { center: [50, -2, 5], arcRadius: 11, arcAngle: Math.PI * 0.55, yOffset: -2 },
    'Phase 4': { center: [15, 6, -25], arcRadius: 14, arcAngle: Math.PI * 0.7, yOffset: 6 },
    'Phase 5': { center: [-20, -1, -18], arcRadius: 13, arcAngle: Math.PI * 0.65, yOffset: -1 },
    'Phase 6': { center: [40, 4, -35], arcRadius: 8, arcAngle: Math.PI * 0.4, yOffset: 4 },
    'Pre-Phase 1': { center: [-45, 2, -10], arcRadius: 6, arcAngle: Math.PI * 0.3, yOffset: 2 },
    'Pre-Phase 4': { center: [-30, 8, -30], arcRadius: 10, arcAngle: Math.PI * 0.5, yOffset: 8 },
    'Phase 1-5': { center: [60, 0, 15], arcRadius: 7, arcAngle: Math.PI * 0.35, yOffset: 0 },
    'none': { center: [-35, -5, 15], arcRadius: 10, arcAngle: Math.PI * 0.5, yOffset: -5 },
}

/** Each phase on its own arc around its cluster centre, in timeline order within the phase. */
export function phasePositions(phases: ReadonlyArray<PhaseLabel | null>): Vec3[] {
    const groups = new Map<PhaseLabel | 'none', number[]>()
    phases.forEach((phase, index) => {
        const key = phase ?? 'none'
        const list = groups.get(key) ?? []
        list.push(index)
        groups.set(key, list)
    })
    const positions: Vec3[] = phases.map(() => [0, 0, 0])
    for (const [key, indices] of groups) {
        const cluster = PHASE_CLUSTERS[key] ?? PHASE_CLUSTERS.none
        indices.forEach((index, local) => {
            const t = indices.length > 1 ? local / (indices.length - 1) : 0.5
            const angle = -cluster.arcAngle / 2 + t * cluster.arcAngle
            positions[index] = [
                cluster.center[0] + Math.sin(angle) * cluster.arcRadius,
                cluster.yOffset + Math.sin(t * Math.PI) * 2.5 + Math.cos(angle * 2) * 0.8,
                cluster.center[2] + Math.cos(angle) * cluster.arcRadius * 0.4,
            ]
        })
    }
    return positions
}

/**
 * Poster positions for a layout. `phases` (one per title) is only used by
 * "phase". `mirrored` ("Vorm spiegelen") flips every layout left to
 * right, so a ring that turns from left to right turns the other way.
 */
export function timelinePositions(shape: View3dShape, count: number, phases: ReadonlyArray<PhaseLabel | null> = [], mirrored = false): Vec3[] {
    const positions = layoutPositions(shape, count, phases)
    return mirrored ? positions.map(([x, y, z]) => [-x, y, z]) : positions
}

function layoutPositions(shape: View3dShape, count: number, phases: ReadonlyArray<PhaseLabel | null>): Vec3[] {
    switch (shape) {
        case 'phase': return phasePositions(Array.from({ length: count }, (_, i) => phases[i] ?? null))
        case 'galaxy': return galaxyPositions(count)
        case 'helix': return helixPositions(count)
        case 'grid': return gridPositions(count)
        case 'sphere': return spherePositions(count)
        case 'ring': return ringPositions(count)
        case 'zigzag': return zigzagPositions(count)
        case 'vortex': return vortexPositions(count)
        default: return spiralPositions(count)
    }
}

/**
 * Index of the first title of every phase, in timeline order (phase labels in
 * the scene). A phase that comes back later gets no second label.
 */
export function phaseStarts(phases: ReadonlyArray<PhaseLabel | null>): number[] {
    const starts: number[] = []
    const seen = new Set<PhaseLabel | null>()
    phases.forEach((phase, index) => {
        if (seen.has(phase)) return
        seen.add(phase)
        starts.push(index)
    })
    return starts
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

/** How far a layout reaches from the scene origin (bounds radius plus the offset of its centre). */
export function layoutReach(positions: readonly Vec3[]): number {
    const { center, radius } = boundsOf(positions)
    return radius + Math.hypot(center[0], center[1], center[2])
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
