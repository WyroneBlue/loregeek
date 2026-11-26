/**
 * 3D view settings (OJBCX / mqcvj) and the List/3D choice on /timeline.
 * Pure: no three.js and no Vue, so stores, scenes and unit tests share it.
 * Stored per device under `loregeek:3d-settings` (stores/view3d.ts).
 */

export const VIEW3D_SHAPES = ['spiral', 'helix'] as const
export const VIEW3D_MOVEMENTS = ['snap', 'free'] as const
export const VIEW3D_QUALITIES = ['low', 'medium', 'high'] as const
export const TIMELINE_VIEWS = ['list', '3d'] as const

/** Layout of the 3D timeline: the two shapes kept from the nine old layouts. */
export type View3dShape = (typeof VIEW3D_SHAPES)[number]
/** "Per titel" snaps the camera from title to title; "Vrij" lets the wheel pan freely. */
export type View3dMovement = (typeof VIEW3D_MOVEMENTS)[number]
export type View3dQuality = (typeof VIEW3D_QUALITIES)[number]
export type TimelineView = (typeof TIMELINE_VIEWS)[number]

export interface View3dSettings {
    shape: View3dShape
    movement: View3dMovement
    quality: View3dQuality
    /** Vorige/volgende-knoppen. */
    prevNext: boolean
    /** Titels bij posters: the title is drawn on each poster. */
    posterTitles: boolean
}

export const DEFAULT_VIEW3D_SETTINGS: Readonly<View3dSettings> = Object.freeze({
    shape: 'spiral',
    movement: 'snap',
    quality: 'medium',
    prevNext: true,
    posterTitles: true,
})

export const DEFAULT_TIMELINE_VIEW: TimelineView = 'list'

function oneOf<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
    return typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : fallback
}

function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback
}

/** Reads a stored blob; unknown or broken values fall back to the defaults field by field. */
export function parseView3dSettings(raw: unknown): View3dSettings {
    const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    const d = DEFAULT_VIEW3D_SETTINGS
    return {
        shape: oneOf(VIEW3D_SHAPES, source.shape, d.shape),
        movement: oneOf(VIEW3D_MOVEMENTS, source.movement, d.movement),
        quality: oneOf(VIEW3D_QUALITIES, source.quality, d.quality),
        prevNext: bool(source.prevNext, d.prevNext),
        posterTitles: bool(source.posterTitles, d.posterTitles),
    }
}

/**
 * Maps the pre-rebuild view options (scrollBehavior, scrollToNextEnabled,
 * particleDensity) onto the new settings; everything else is dropped.
 */
export function fromLegacyViewOptions(old: Record<string, unknown>): Partial<View3dSettings> {
    const result: Partial<View3dSettings> = {}
    if (old.scrollBehavior === 'snap' || old.scrollBehavior === 'free') result.movement = old.scrollBehavior
    if (typeof old.scrollToNextEnabled === 'boolean') result.prevNext = old.scrollToNextEnabled
    if (old.particleDensity === 'low' || old.particleDensity === 'medium' || old.particleDensity === 'high') result.quality = old.particleDensity
    return result
}

export function parseTimelineView(raw: unknown): TimelineView {
    return oneOf(TIMELINE_VIEWS, raw, DEFAULT_TIMELINE_VIEW)
}

export interface QualityPreset {
    /** Upper bound for the renderer's device pixel ratio. */
    maxPixelRatio: number
    antialias: boolean
    /** Background stars per scene. */
    stars: number
    /** Soft background clouds (nebulae) per scene. */
    nebulae: number
    /** Sparkle points per title along the timeline path. */
    pathDotsPerTitle: number
    /** Sphere segments for planets and the globe. */
    sphereSegments: number
}

export const QUALITY_PRESETS: Readonly<Record<View3dQuality, QualityPreset>> = Object.freeze({
    low: { maxPixelRatio: 1, antialias: false, stars: 800, nebulae: 3, pathDotsPerTitle: 0, sphereSegments: 24 },
    medium: { maxPixelRatio: 1.5, antialias: true, stars: 1800, nebulae: 6, pathDotsPerTitle: 3, sphereSegments: 40 },
    high: { maxPixelRatio: 2, antialias: true, stars: 3000, nebulae: 10, pathDotsPerTitle: 5, sphereSegments: 64 },
})

/** Pixel ratio the renderer uses: the device ratio, capped by the preset. */
export function cappedPixelRatio(quality: View3dQuality, deviceRatio: number): number {
    const ratio = Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1
    return Math.min(ratio, QUALITY_PRESETS[quality].maxPixelRatio)
}

export interface SceneMotion {
    /** Camera flights; false = the camera jumps. */
    animateCamera: boolean
    /** Twinkling stars, drifting nebulae, bobbing posters, idle rotation. */
    animateBackground: boolean
}

/** "Minder beweging" overrides every camera animation and freezes stars and nebulae. */
export function sceneMotion(reducedMotion: boolean): SceneMotion {
    return { animateCamera: !reducedMotion, animateBackground: !reducedMotion }
}

/** Flight duration in seconds: 0 under reduced motion, so callers set the end state at once. */
export function flightDuration(motion: SceneMotion, seconds: number): number {
    return motion.animateCamera ? seconds : 0
}
