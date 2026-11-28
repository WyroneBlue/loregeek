/**
 * The signature layer of a travel (design F9pCA "Signatuur per locatie"):
 * generic layer data per preset and per type default. Every effect is built
 * from plain particles, gradients, fog and light (TravelSignature.vue draws
 * them on a 2D canvas); no film shots, logos or figures (note m59Ye).
 *
 * Quality follows the 3D setting (note s0U4qK): the graphics preset scales
 * the particle counts like the scenes do (PARTICLE_FACTORS) and the light
 * preset drops the soft glow. The timing never changes with quality.
 */
import type { LocationTravelEffect } from '#shared/catalog'
import { GRAPHICS_PROFILES, PARTICLE_FACTORS, type View3dGraphics } from '~/utils/view3d'

export type SignatureEffect = Exclude<LocationTravelEffect, 'none'>

/** How a layer moves (one drawing routine each in TravelSignature.vue). */
export type SignatureKind =
    | 'mist' // Vormir: tinted mist layers drift in and part to the edges
    | 'beam' // Asgard: a narrow prismatic beam widens and fades
    | 'core' // Nidavellir: a nearly dead core flickers, flares and sweeps warm light
    | 'burst' // Quantum: particles shoot outward from a point
    | 'portal' // Sakaar: a round opening rushes at the camera, debris tumbles past
    | 'dust' // Titan: dust blows in diagonally, then settles
    | 'lights' // Knowhere: a dark mass where work lights switch on one by one
    | 'atmosphere' // Earth: the atmosphere brightens, a cloud veil passes
    | 'orbit' // planet: an arc of light sweeps over, the terminator slides
    | 'veil' // realm: two soft light veils part like a curtain
    | 'fold' // dimension: mirrored planes fold open
    | 'grid' // construct: grid lines run to one point

export interface SignatureSpec {
    kind: SignatureKind
    /** Main colour, then accents (CSS colours). */
    colors: readonly string[]
    /** Particles, blobs, lights or lines at the medium setting (scaled per graphics preset). */
    count: number
}

export const SIGNATURE_SPECS: Readonly<Record<SignatureEffect, SignatureSpec>> = Object.freeze({
    vormir: { kind: 'mist', colors: ['#7a1f24', '#b8423c', '#e07a6a'], count: 18 },
    asgard: { kind: 'beam', colors: ['#fff8e8', '#ff9a8a', '#ffd27a', '#9df0c4', '#86b8ff', '#c9a2ff'], count: 46 },
    nidavellir: { kind: 'core', colors: ['#ffb347', '#ff7a1a', '#3a1d0a'], count: 3 },
    quantum: { kind: 'burst', colors: ['#ffc46b', '#7fd6c9', '#fff4dc'], count: 90 },
    sakaar: { kind: 'portal', colors: ['#f2a33a', '#d9568a', '#6b5a4e'], count: 26 },
    titan: { kind: 'dust', colors: ['#c98b4b', '#a86a36', '#e3b27a'], count: 140 },
    knowhere: { kind: 'lights', colors: ['#ffe2a8', '#ffb35c', '#0b0a0d'], count: 16 },
    earth: { kind: 'atmosphere', colors: ['#c4dcf2', '#eef5fc', '#ffffff'], count: 14 },
    planet: { kind: 'orbit', colors: ['#dfe8ff', '#8fb2ff'], count: 1 },
    realm: { kind: 'veil', colors: ['#fff3d6', '#d9e4ff'], count: 2 },
    dimension: { kind: 'fold', colors: ['#cfd8ff', '#ffffff'], count: 6 },
    construct: { kind: 'grid', colors: ['#bcd3ff', '#ffffff'], count: 14 },
})

export interface SignatureLayer extends SignatureSpec {
    effect: SignatureEffect
    /** Soft glow and blur (off on the light preset). */
    glow: boolean
    /** Upper bound for the layer's pixel ratio (the graphics preset's cap). */
    maxPixelRatio: number
}

const MAX_PIXEL_RATIO: Readonly<Record<View3dGraphics, number>> = Object.freeze({ best: 2, standard: 1.5, fast: 1 })

/**
 * The layer data for a travel effect at a graphics preset; null for "none"
 * (a locked place: the mist sphere and no signature, uTVdg rule 9).
 */
export function signatureLayer(effect: LocationTravelEffect, graphics: View3dGraphics): SignatureLayer | null {
    if (effect === 'none') return null
    const spec = SIGNATURE_SPECS[effect]
    const profile = GRAPHICS_PROFILES[graphics] ?? GRAPHICS_PROFILES.standard
    // Counts below 4 are structure (rings, veils), not density: they never scale.
    const count = spec.count < 4 ? spec.count : Math.max(3, Math.round(spec.count * PARTICLE_FACTORS[profile.particles]))
    return {
        ...spec,
        effect,
        count,
        glow: profile.quality !== 'low',
        maxPixelRatio: MAX_PIXEL_RATIO[graphics] ?? 1.5,
    }
}

/**
 * Envelope of a signature layer over its window (F9pCA: in 250 ms, peak at
 * 500 ms, gone before 850 ms): rises over the first 40 %, then fades out.
 */
export function signatureEnvelope(progress: number): number {
    const p = progress <= 0 ? 0 : progress >= 1 ? 1 : progress
    if (p < 0.4) {
        const t = p / 0.4
        return 1 - (1 - t) * (1 - t)
    }
    const t = (p - 0.4) / 0.6
    return 1 - t * t
}

/** Small seeded random generator, so every travel of a place looks the same (and screenshots are stable). */
export function travelRandom(seed: number): () => number {
    let state = seed >>> 0 || 1
    return () => {
        state = (state + 0x6D2B79F5) >>> 0
        let t = state
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}
