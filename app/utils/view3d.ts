/**
 * 3D view settings (OJBCX / mqcvj) and the List/3D choice on /timeline.
 * Pure: no three.js and no Vue, so stores, scenes and unit tests share it.
 * Stored per device under `loregeek:3d-settings` (stores/view3d.ts), with a
 * version number (`v`). v3 (docs/plan-3d-settings-v3.md) keeps a few clear
 * choices: one graphics preset instead of quality, particles and Watcher
 * style, a Besturing group and camera transitions. docs/3d-parity.md lists
 * where each option comes from in the pre-rebuild app.
 */
import { FAVORITE_HEROES } from './favoriteHeroes'

/** The nine 3D timeline layouts of the pre-rebuild app (types/universe.ts there). */
export const VIEW3D_SHAPES = ['phase', 'galaxy', 'spiral', 'helix', 'grid', 'sphere', 'ring', 'zigzag', 'vortex'] as const
export const VIEW3D_MOVEMENTS = ['snap', 'free'] as const
/** Graphics preset (v3): one choice for render quality, particles, Watcher style and drift. */
export const VIEW3D_GRAPHICS = ['best', 'standard', 'fast'] as const
/** Which wheel direction steps forward through the timeline (`down` = the usual page direction). */
export const SCROLL_FORWARDS = ['down', 'up'] as const
export const SCROLL_SPEEDS = ['calm', 'normal', 'fast'] as const
/**
 * Which flick direction steps forward. Physical, not mirrored in RTL: a flick
 * to the left moves the content left, whatever the reading direction.
 */
export const SWIPE_FORWARDS = ['left', 'right'] as const
/** `focus`: the first tap focuses, a tap on the focused poster opens it; `open`: the first tap opens. */
export const POSTER_CLICKS = ['focus', 'open'] as const
/** Where the 3D timeline opens: the first title, the last focused one, "Hier ben je" or the favourite hero. */
export const START_ATS = ['beginning', 'resume', 'next', 'hero'] as const
/** Camera flight style between titles (Vloeiend / Vlot / Filmisch / Direct). */
export const VIEW3D_TRANSITIONS = ['smooth', 'swift', 'cinematic', 'cut'] as const
/** Render quality and particle density are internal to the graphics profiles since v3. */
export const VIEW3D_QUALITIES = ['low', 'medium', 'high'] as const
export const PARTICLE_DENSITIES = ['low', 'medium', 'high'] as const
export const WATCHER_STYLES = ['sprite', '3d'] as const
/** The six scene themes of the pre-rebuild app; they only colour the 3D scenes, never the UI. */
export const SCENE_THEMES = ['default', 'sacred-timeline', 'quantum-realm', 'dark-dimension', 'asgard', 'void'] as const
export const TIMELINE_VIEWS = ['list', '3d'] as const

/** Layout of the 3D timeline. */
export type View3dShape = (typeof VIEW3D_SHAPES)[number]
/** "Per titel" snaps the camera from title to title; "Vrij" lets the wheel zoom freely. */
export type View3dMovement = (typeof VIEW3D_MOVEMENTS)[number]
export type View3dGraphics = (typeof VIEW3D_GRAPHICS)[number]
export type ScrollForward = (typeof SCROLL_FORWARDS)[number]
export type ScrollSpeed = (typeof SCROLL_SPEEDS)[number]
export type SwipeForward = (typeof SWIPE_FORWARDS)[number]
export type PosterClick = (typeof POSTER_CLICKS)[number]
export type StartAt = (typeof START_ATS)[number]
export type View3dTransition = (typeof VIEW3D_TRANSITIONS)[number]
export type View3dQuality = (typeof VIEW3D_QUALITIES)[number]
export type ParticleDensity = (typeof PARTICLE_DENSITIES)[number]
export type WatcherStyle = (typeof WATCHER_STYLES)[number]
export type SceneTheme = (typeof SCENE_THEMES)[number]
export type TimelineView = (typeof TIMELINE_VIEWS)[number]

/**
 * Version of the stored blob. v3 folded quality, particle density, Watcher
 * style and drift into `graphics` and fixed card size, poster titles,
 * prev/next and camera follow. Phase labels were fixed on for a while and are
 * a choice again. Older blobs are read field by field.
 */
export const VIEW3D_SETTINGS_VERSION = 3

export interface View3dSettings {
    /** Weergave */
    shape: View3dShape
    /** "Vorm spiegelen": the layout mirrored left to right, so the timeline starts on the right. */
    mirrorLayout: boolean
    theme: SceneTheme
    graphics: View3dGraphics
    /** Phase names in the 3D timeline, one per phase; off by default. */
    phaseLabels: boolean
    /** Besturing */
    movement: View3dMovement
    scrollForward: ScrollForward
    scrollSpeed: ScrollSpeed
    swipeForward: SwipeForward
    posterClick: PosterClick
    startAt: StartAt
    /** Slug of a hero in FAVORITE_HEROES; used when `startAt` is `hero`. */
    favoriteHero: string | null
    /** Dragging the globe turns it the other way (Aarde only). */
    invertGlobeDrag: boolean
    /** Beweging */
    transition: View3dTransition
}

export const DEFAULT_VIEW3D_SETTINGS: Readonly<View3dSettings> = Object.freeze({
    shape: 'spiral',
    mirrorLayout: false,
    theme: 'default',
    graphics: 'standard',
    phaseLabels: false,
    movement: 'snap',
    scrollForward: 'down',
    scrollSpeed: 'normal',
    swipeForward: 'left',
    posterClick: 'focus',
    startAt: 'next',
    favoriteHero: null,
    invertGlobeDrag: false,
    transition: 'smooth',
})

export const DEFAULT_TIMELINE_VIEW: TimelineView = 'list'

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
    return typeof value === 'string' && (list as readonly string[]).includes(value)
}

function oneOf<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
    return isOneOf(list, value) ? value : fallback
}

function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback
}

function heroSlug(value: unknown): string | null {
    return typeof value === 'string' && FAVORITE_HEROES.some(hero => hero.slug === value) ? value : null
}

export interface GraphicsProfile {
    quality: View3dQuality
    particles: ParticleDensity
    watcherStyle: WatcherStyle
    /** Posters float slowly around their place (never under "Minder beweging"). */
    drift: boolean
}

export const GRAPHICS_PROFILES: Readonly<Record<View3dGraphics, GraphicsProfile>> = Object.freeze({
    best: { quality: 'high', particles: 'high', watcherStyle: '3d', drift: true },
    standard: { quality: 'medium', particles: 'medium', watcherStyle: '3d', drift: false },
    fast: { quality: 'low', particles: 'low', watcherStyle: 'sprite', drift: false },
})

/** Tie-break order: the default first, then the light preset. */
const GRAPHICS_TIE_ORDER: readonly View3dGraphics[] = ['standard', 'fast', 'best']

const level = (value: View3dQuality | ParticleDensity) => VIEW3D_QUALITIES.indexOf(value as View3dQuality)

/**
 * The graphics preset closest to a pre-v3 blob (`quality`, `particleDensity`,
 * `watcherStyle`, `layoutDrift`). Only the fields present count: filling
 * missing ones with defaults would pull a "low particles + sprite" choice
 * (a weak device) towards standard. The distance is a weighted L1 (quality
 * counts double, it costs the most frame time). Ties go to standard, then
 * fast. A blob without any of the four fields maps to standard.
 */
export function nearestGraphics(source: Record<string, unknown>): View3dGraphics {
    const hasQuality = isOneOf(VIEW3D_QUALITIES, source.quality)
    const hasParticles = isOneOf(PARTICLE_DENSITIES, source.particleDensity)
    const hasWatcher = isOneOf(WATCHER_STYLES, source.watcherStyle)
    const hasDrift = typeof source.layoutDrift === 'boolean'
    if (!hasQuality && !hasParticles && !hasWatcher && !hasDrift) return 'standard'
    let best: View3dGraphics = 'standard'
    let bestDistance = Number.POSITIVE_INFINITY
    for (const key of GRAPHICS_TIE_ORDER) {
        const profile = GRAPHICS_PROFILES[key]
        const distance = (hasQuality ? 2 * Math.abs(level(profile.quality) - level(source.quality as View3dQuality)) : 0)
            + (hasParticles ? Math.abs(level(profile.particles) - level(source.particleDensity as ParticleDensity)) : 0)
            + (hasWatcher && profile.watcherStyle !== source.watcherStyle ? 1 : 0)
            + (hasDrift && profile.drift !== source.layoutDrift ? 1 : 0)
        if (distance < bestDistance) {
            best = key
            bestDistance = distance
        }
    }
    return best
}

/**
 * Reads a stored blob (any version) field by field; unknown or broken values
 * fall back to the defaults, and retired fields are ignored (`worldsLayout`,
 * the layout of the removed Werelden screen). Keyed on which fields are
 * present, never on `v`: the store re-parses its own patched object, which
 * carries no version.
 */
export function parseView3dSettings(raw: unknown): View3dSettings {
    const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    const d = DEFAULT_VIEW3D_SETTINGS
    const favoriteHero = heroSlug(source.favoriteHero)
    return {
        shape: oneOf(VIEW3D_SHAPES, source.shape, d.shape),
        mirrorLayout: bool(source.mirrorLayout, d.mirrorLayout),
        theme: oneOf(SCENE_THEMES, source.theme, d.theme),
        graphics: isOneOf(VIEW3D_GRAPHICS, source.graphics) ? source.graphics : nearestGraphics(source),
        phaseLabels: bool(source.phaseLabels, d.phaseLabels),
        movement: oneOf(VIEW3D_MOVEMENTS, source.movement, d.movement),
        scrollForward: oneOf(SCROLL_FORWARDS, source.scrollForward, d.scrollForward),
        scrollSpeed: oneOf(SCROLL_SPEEDS, source.scrollSpeed, d.scrollSpeed),
        swipeForward: oneOf(SWIPE_FORWARDS, source.swipeForward, d.swipeForward),
        posterClick: oneOf(POSTER_CLICKS, source.posterClick, d.posterClick),
        // Before v3 a chosen favourite hero meant "start there".
        startAt: oneOf(START_ATS, source.startAt, favoriteHero ? 'hero' : d.startAt),
        favoriteHero,
        invertGlobeDrag: bool(source.invertGlobeDrag, d.invertGlobeDrag),
        transition: oneOf(VIEW3D_TRANSITIONS, source.transition, d.transition),
    }
}

/** What is written to `loregeek:3d-settings`. */
export function serializeView3dSettings(settings: View3dSettings): View3dSettings & { v: number } {
    return { v: VIEW3D_SETTINGS_VERSION, ...settings }
}

/**
 * Maps the pre-rebuild `lorely:settings` blob onto the 3D settings. Language,
 * "Minder beweging" and easter eggs are handled by migrateLegacySettings
 * (utils/storage.ts). Particle density, Watcher style and drift pick the
 * nearest graphics preset; card size, prev/next and camera follow are fixed
 * since v3, phase labels start at their default, and autoplayTrailers has no
 * 3D meaning.
 */
export function fromLegacyViewOptions(old: Record<string, unknown>): Partial<View3dSettings> {
    const result: Partial<View3dSettings> = {}
    if (old.scrollBehavior === 'snap' || old.scrollBehavior === 'free') result.movement = old.scrollBehavior
    if (typeof old.invertGlobeDrag === 'boolean') result.invertGlobeDrag = old.invertGlobeDrag
    if (isOneOf(SCENE_THEMES, old.theme)) result.theme = old.theme
    if ('particleDensity' in old || 'watcherStyle' in old || 'layoutDrift' in old) result.graphics = nearestGraphics(old)
    const hero = heroSlug(old.favoriteCharacter)
    if (hero) {
        result.favoriteHero = hero
        result.startAt = 'hero'
    }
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

/** Render preset of a graphics choice: its quality with its particle density applied. */
export function graphicsPreset(graphics: View3dGraphics): QualityPreset {
    const profile = GRAPHICS_PROFILES[graphics]
    return scenePreset(profile.quality, profile.particles)
}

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

export interface TransitionProfile {
    /** GSAP ease of a camera flight. */
    ease: string
    /** Multiplier on the scene's own flight durations (0 = the camera cuts). */
    scale: number
}

/** "Overgang": smooth is the look before v3 (0.85 s per title, 1.3 s to the overview). */
export const TRANSITION_PROFILES: Readonly<Record<View3dTransition, TransitionProfile>> = Object.freeze({
    smooth: { ease: 'power3.inOut', scale: 1 },
    swift: { ease: 'power2.out', scale: 0.55 },
    cinematic: { ease: 'sine.inOut', scale: 2 },
    cut: { ease: 'none', scale: 0 },
})

/** Base ("smooth") flight to a title in the 3D timeline, in seconds. */
export const TITLE_FLIGHT_SECONDS = 0.85
/** Base ("smooth") flight to the overview of the whole layout, in seconds. */
export const OVERVIEW_FLIGHT_SECONDS = 1.3

/** Rapid stepping (prev/next in quick succession) never flies longer than this, so the camera keeps pace. */
export const RAPID_FLIGHT_SECONDS = 0.4

export interface FlightProfile {
    /** Seconds; 0 = set the end state at once. */
    duration: number
    ease: string
}

/**
 * Duration and ease of one camera flight: the scene's base duration scaled
 * by the chosen transition, capped at RAPID_FLIGHT_SECONDS (power2.out) while
 * stepping fast. "Minder beweging" and `cut` always give 0.
 */
export function flightProfile(transition: View3dTransition, motion: SceneMotion, baseSeconds: number, rapid = false): FlightProfile {
    const profile = TRANSITION_PROFILES[transition] ?? TRANSITION_PROFILES.smooth
    const seconds = baseSeconds * profile.scale
    if (!motion.animateCamera || seconds <= 0) return { duration: 0, ease: 'none' }
    if (rapid) return { duration: Math.min(RAPID_FLIGHT_SECONDS, seconds), ease: 'power2.out' }
    return { duration: seconds, ease: profile.ease }
}

export interface ScrollProfile {
    /** Accumulated wheel pixels per title step (Per titel). */
    step: number
    /** Milliseconds after a step during which the wheel is ignored. */
    cooldownMs: number
    /** Multiplier on free wheel zoom and on the globe zoom. */
    zoomFactor: number
}

export const SCROLL_PROFILES: Readonly<Record<ScrollSpeed, ScrollProfile>> = Object.freeze({
    calm: { step: 100, cooldownMs: 250, zoomFactor: 0.6 },
    normal: { step: 40, cooldownMs: 0, zoomFactor: 1 },
    fast: { step: 20, cooldownMs: 0, zoomFactor: 1.7 },
})

export interface SceneControls {
    /** Title step for a wheel turn with a positive deltaY (towards the user / "down"). */
    wheelStep: 1 | -1
    /**
     * Title step for a flick or scroll to the left (physical; not mirrored in
     * an RTL locale, but flipped with a mirrored layout, so the swipe keeps
     * pulling the next title in from where it lies).
     */
    swipeStep: 1 | -1
    scroll: ScrollProfile
    posterClick: PosterClick
    /** +1 or -1: direction the globe turns for a horizontal drag. */
    globeDragDirection: 1 | -1
}

/**
 * The "Besturing" settings as numbers for the scenes. Direction is applied
 * here and by the timeline only, never in the shared pointer composable, so
 * the globe zoom never flips with the timeline's scroll direction.
 */
export function sceneControls(settings: Pick<View3dSettings, 'scrollForward' | 'scrollSpeed' | 'swipeForward' | 'posterClick' | 'invertGlobeDrag'> & { mirrorLayout?: boolean }): SceneControls {
    const swipe = settings.swipeForward === 'right' ? -1 : 1
    return {
        wheelStep: settings.scrollForward === 'up' ? -1 : 1,
        swipeStep: settings.mirrorLayout ? (-swipe as 1 | -1) : swipe,
        scroll: SCROLL_PROFILES[settings.scrollSpeed] ?? SCROLL_PROFILES.normal,
        posterClick: settings.posterClick,
        globeDragDirection: settings.invertGlobeDrag ? 1 : -1,
    }
}

export interface SceneBehaviour {
    /** Posters drift: the graphics preset, but never under "Minder beweging". */
    drift: boolean
    /** +1 or -1: direction the globe turns for a horizontal drag. */
    globeDragDirection: 1 | -1
}

/** Drift and globe direction after "Minder beweging" is applied. The camera always follows the focused title since v3. */
export function sceneBehaviour(settings: Pick<View3dSettings, 'graphics' | 'invertGlobeDrag'>, reducedMotion: boolean): SceneBehaviour {
    const profile = GRAPHICS_PROFILES[settings.graphics] ?? GRAPHICS_PROFILES.standard
    return {
        drift: profile.drift && !reducedMotion,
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
