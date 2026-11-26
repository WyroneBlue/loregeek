/**
 * 3D view settings (OJBCX / mqcvj) and the List/3D choice on /timeline.
 * Pure: no three.js and no Vue, so stores, scenes and unit tests share it.
 * Stored per device under `loregeek:3d-settings` (stores/view3d.ts), with a
 * version number (`v`). Defaults equal the look of the rebuilt app, so nothing
 * changes for someone who never opens the settings. docs/3d-parity.md lists
 * where each option comes from in the pre-rebuild app.
 */
import { FAVORITE_HEROES } from './favoriteHeroes'

/** The nine 3D timeline layouts of the pre-rebuild app (types/universe.ts there). */
export const VIEW3D_SHAPES = ['phase', 'galaxy', 'spiral', 'helix', 'grid', 'sphere', 'ring', 'zigzag', 'vortex'] as const
/** The nine Werelden layouts of the pre-rebuild app (usePlanetLayout there). */
export const WORLDS_LAYOUTS = ['orbital', 'galaxy', 'spiral', 'helix', 'grid', 'sphere', 'ring', 'zigzag', 'vortex'] as const
export const VIEW3D_MOVEMENTS = ['snap', 'free'] as const
export const VIEW3D_QUALITIES = ['low', 'medium', 'high'] as const
export const CARD_SIZES = ['small', 'medium', 'large'] as const
export const PARTICLE_DENSITIES = ['low', 'medium', 'high'] as const
export const WATCHER_STYLES = ['sprite', '3d'] as const
/** The six scene themes of the pre-rebuild app; they only colour the 3D scenes, never the UI. */
export const SCENE_THEMES = ['default', 'sacred-timeline', 'quantum-realm', 'dark-dimension', 'asgard', 'void'] as const
export const TIMELINE_VIEWS = ['list', '3d'] as const

/** Layout of the 3D timeline. */
export type View3dShape = (typeof VIEW3D_SHAPES)[number]
export type WorldsLayout = (typeof WORLDS_LAYOUTS)[number]
/** "Per titel" snaps the camera from title to title; "Vrij" lets the wheel zoom freely. */
export type View3dMovement = (typeof VIEW3D_MOVEMENTS)[number]
export type View3dQuality = (typeof VIEW3D_QUALITIES)[number]
export type CardSize = (typeof CARD_SIZES)[number]
export type ParticleDensity = (typeof PARTICLE_DENSITIES)[number]
export type WatcherStyle = (typeof WATCHER_STYLES)[number]
export type SceneTheme = (typeof SCENE_THEMES)[number]
export type TimelineView = (typeof TIMELINE_VIEWS)[number]

/** Version of the stored blob; older blobs (no `v`) are read field by field. */
export const VIEW3D_SETTINGS_VERSION = 2

export interface View3dSettings {
    /** Weergave */
    shape: View3dShape
    worldsLayout: WorldsLayout
    cardSize: CardSize
    /** Phase names above the first poster of every phase. */
    phaseLabels: boolean
    /** Titels bij posters: the title is drawn on each poster. */
    posterTitles: boolean
    /** Camera */
    movement: View3dMovement
    /** Vorige/volgende-knoppen. */
    prevNext: boolean
    /** The camera follows the chosen title or world; off = it stays where you put it. */
    cameraAutoReset: boolean
    /** Posters and worlds float slowly around their place. */
    layoutDrift: boolean
    /** Dragging the globe turns it the other way. */
    invertGlobeDrag: boolean
    /** Slug of a hero in FAVORITE_HEROES; the 3D timeline opens at that hero's first title. */
    favoriteHero: string | null
    /** Sfeer */
    theme: SceneTheme
    particleDensity: ParticleDensity
    quality: View3dQuality
    /** Extra's */
    watcherStyle: WatcherStyle
}

export const DEFAULT_VIEW3D_SETTINGS: Readonly<View3dSettings> = Object.freeze({
    shape: 'spiral',
    worldsLayout: 'orbital',
    cardSize: 'medium',
    phaseLabels: false,
    posterTitles: true,
    movement: 'snap',
    prevNext: true,
    cameraAutoReset: true,
    layoutDrift: false,
    invertGlobeDrag: false,
    favoriteHero: null,
    theme: 'default',
    particleDensity: 'medium',
    quality: 'medium',
    watcherStyle: 'sprite',
})

export const DEFAULT_TIMELINE_VIEW: TimelineView = 'list'

function oneOf<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
    return typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : fallback
}

function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback
}

function heroSlug(value: unknown): string | null {
    return typeof value === 'string' && FAVORITE_HEROES.some(hero => hero.slug === value) ? value : null
}

/** Reads a stored blob (any version); unknown or broken values fall back to the defaults field by field. */
export function parseView3dSettings(raw: unknown): View3dSettings {
    const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    const d = DEFAULT_VIEW3D_SETTINGS
    return {
        shape: oneOf(VIEW3D_SHAPES, source.shape, d.shape),
        worldsLayout: oneOf(WORLDS_LAYOUTS, source.worldsLayout, d.worldsLayout),
        cardSize: oneOf(CARD_SIZES, source.cardSize, d.cardSize),
        phaseLabels: bool(source.phaseLabels, d.phaseLabels),
        posterTitles: bool(source.posterTitles, d.posterTitles),
        movement: oneOf(VIEW3D_MOVEMENTS, source.movement, d.movement),
        prevNext: bool(source.prevNext, d.prevNext),
        cameraAutoReset: bool(source.cameraAutoReset, d.cameraAutoReset),
        layoutDrift: bool(source.layoutDrift, d.layoutDrift),
        invertGlobeDrag: bool(source.invertGlobeDrag, d.invertGlobeDrag),
        favoriteHero: heroSlug(source.favoriteHero),
        theme: oneOf(SCENE_THEMES, source.theme, d.theme),
        particleDensity: oneOf(PARTICLE_DENSITIES, source.particleDensity, d.particleDensity),
        quality: oneOf(VIEW3D_QUALITIES, source.quality, d.quality),
        watcherStyle: oneOf(WATCHER_STYLES, source.watcherStyle, d.watcherStyle),
    }
}

/** What is written to `loregeek:3d-settings`. */
export function serializeView3dSettings(settings: View3dSettings): View3dSettings & { v: number } {
    return { v: VIEW3D_SETTINGS_VERSION, ...settings }
}

/**
 * Maps the pre-rebuild `lorely:settings` blob onto the 3D settings. Language,
 * "Minder beweging" and easter eggs are handled by migrateLegacySettings
 * (utils/storage.ts); autoplayTrailers has no 3D meaning and is dropped.
 */
export function fromLegacyViewOptions(old: Record<string, unknown>): Partial<View3dSettings> {
    const result: Partial<View3dSettings> = {}
    if (old.scrollBehavior === 'snap' || old.scrollBehavior === 'free') result.movement = old.scrollBehavior
    if (typeof old.scrollToNextEnabled === 'boolean') result.prevNext = old.scrollToNextEnabled
    if (typeof old.showPhaseLabels === 'boolean') result.phaseLabels = old.showPhaseLabels
    if (typeof old.cameraAutoReset === 'boolean') result.cameraAutoReset = old.cameraAutoReset
    if (typeof old.layoutDrift === 'boolean') result.layoutDrift = old.layoutDrift
    if (typeof old.invertGlobeDrag === 'boolean') result.invertGlobeDrag = old.invertGlobeDrag
    if ((CARD_SIZES as readonly unknown[]).includes(old.cardSize)) result.cardSize = old.cardSize as CardSize
    if ((PARTICLE_DENSITIES as readonly unknown[]).includes(old.particleDensity)) result.particleDensity = old.particleDensity as ParticleDensity
    if ((SCENE_THEMES as readonly unknown[]).includes(old.theme)) result.theme = old.theme as SceneTheme
    if ((WATCHER_STYLES as readonly unknown[]).includes(old.watcherStyle)) result.watcherStyle = old.watcherStyle as WatcherStyle
    const hero = heroSlug(old.favoriteCharacter)
    if (hero) result.favoriteHero = hero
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

/** Deeltjesdichtheid multiplies the stars and path sparkles of the quality preset. */
export const PARTICLE_FACTORS: Readonly<Record<ParticleDensity, number>> = Object.freeze({ low: 0.45, medium: 1, high: 1.6 })

/** Quality preset with the particle density applied (medium = the preset itself). */
export function scenePreset(quality: View3dQuality, density: ParticleDensity): QualityPreset {
    const base = QUALITY_PRESETS[quality]
    const factor = PARTICLE_FACTORS[density]
    return {
        ...base,
        stars: Math.round(base.stars * factor),
        pathDotsPerTitle: Math.round(base.pathDotsPerTitle * factor),
    }
}

/** Kaartgrootte: poster scale in the 3D timeline. */
export const CARD_SCALES: Readonly<Record<CardSize, number>> = Object.freeze({ small: 0.8, medium: 1, large: 1.25 })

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

export interface SceneBehaviour {
    /** Posters/worlds drift: the setting, but never under "Minder beweging". */
    drift: boolean
    /** The camera follows the focused title or chosen world (it jumps under reduced motion). */
    follow: boolean
    /** +1 or -1: direction the globe turns for a horizontal drag. */
    globeDragDirection: 1 | -1
}

/** The camera and drift options after "Minder beweging" is applied. */
export function sceneBehaviour(settings: Pick<View3dSettings, 'layoutDrift' | 'cameraAutoReset' | 'invertGlobeDrag'>, reducedMotion: boolean): SceneBehaviour {
    return {
        drift: settings.layoutDrift && !reducedMotion,
        follow: settings.cameraAutoReset,
        globeDragDirection: settings.invertGlobeDrag ? 1 : -1,
    }
}

/** Drift offset of one poster or world at a time (seconds); the old app's formula. */
export function driftOffset(index: number, elapsed: number): [number, number, number] {
    const speed = 0.12
    const amp = 1.2
    const phase = index * 0.7
    return [
        Math.sin(elapsed * speed + phase) * amp * Math.cos(index * 0.3),
        Math.cos(elapsed * speed * 0.7 + phase * 1.3) * amp * 0.5,
        Math.sin(elapsed * speed * 0.5 + phase * 0.9) * amp * Math.sin(index * 0.5),
    ]
}

export interface SceneColors {
    /** Clear colour of the canvas. */
    background: string
    /** Tints for the nebulae; null = each scene's own palette (the default look). */
    nebulae: string[] | null
    /** Tint for the stars; null = natural star colours. */
    stars: string | null
    /** Start and end colour of the timeline path. */
    pathFrom: string
    pathTo: string
}

/**
 * Fixed MCU clear colour of the default theme. It mirrors --lg-bg in
 * assets/css/tokens.css; WebGL cannot read CSS variables.
 */
export const DEFAULT_SCENE_BG = '#070A12'

/**
 * Scene colours per theme (THEME_CONFIG of the pre-rebuild app). Only the
 * WebGL scenes use these; the UI keeps the MCU tokens.
 */
export const SCENE_THEME_COLORS: Readonly<Record<SceneTheme, SceneColors>> = Object.freeze({
    'default': { background: DEFAULT_SCENE_BG, nebulae: null, stars: null, pathFrom: '#F5A623', pathTo: '#8C5CF5' },
    'sacred-timeline': { background: '#0a0804', nebulae: ['#F5A623', '#F59E0B', '#1a1005'], stars: '#F5A623', pathFrom: '#F5A623', pathTo: '#F59E0B' },
    'quantum-realm': { background: '#020208', nebulae: ['#06B6D4', '#22D3EE', '#041525'], stars: '#22D3EE', pathFrom: '#06B6D4', pathTo: '#22D3EE' },
    'dark-dimension': { background: '#080205', nebulae: ['#DC2626', '#7C3AED', '#1a0510'], stars: '#EF4444', pathFrom: '#DC2626', pathTo: '#7C3AED' },
    'asgard': { background: '#050508', nebulae: ['#EAB308', '#0f1528', '#FDE047'], stars: '#FDE047', pathFrom: '#EAB308', pathTo: '#FDE047' },
    'void': { background: '#020504', nebulae: ['#22C55E', '#16A34A', '#021a0a'], stars: '#4ADE80', pathFrom: '#22C55E', pathTo: '#16A34A' },
})

export function sceneColors(theme: SceneTheme): SceneColors {
    return SCENE_THEME_COLORS[theme] ?? SCENE_THEME_COLORS.default
}

/** Tint for nebula `index`: the theme palette in turn, or the scene's own colour. */
export function nebulaTint(colors: SceneColors, index: number, own: string): string {
    if (!colors.nebulae || colors.nebulae.length === 0) return own
    return colors.nebulae[index % colors.nebulae.length] ?? own
}
