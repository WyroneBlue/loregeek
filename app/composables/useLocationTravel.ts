import type { Ref } from 'vue'
import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import { isNameLocked, isOnEarth, resolveLocationKey, transitionPresetFor, type LocationTravelEffect } from '#shared/catalog'
import { locations as allLocations } from '~/data/catalog'
import {
    backRun,
    createRun,
    REST_FRAME,
    runProgress,
    signatureWindow,
    skipTo,
    travelFrame,
    travelPhaseLabel,
    type TravelFrame,
    type TravelMode,
    type TravelPhaseLabel,
    type TravelRun,
} from '~/utils/locationTravel'
import { getSessionStorage } from '~/utils/timelinePosition'
import { TRANSITION_PROFILES } from '~/utils/view3d'

/**
 * Travel to a location screen (design tuvfg / F9pCA, docs/plan-locations.md
 * phase 5). Module level: the places visited in this session (a repeat visit
 * is the short version), the preload of the screen and its 3D chunk, and the
 * intent the navigation hands to the screen. useLocationTravel() then plays
 * the run in the live page.
 */

/** A chip that is not ready by then gets the plain push or crossfade (note v6QQc). */
export const TRAVEL_READY_MS = 400
/** An intent older than this belongs to a navigation that never arrived. */
const INTENT_TTL_MS = 3000
const VISITED_KEY = 'loregeek:travel-visited'

export interface TravelIntent {
    /** Location id the travel goes to. */
    id: string
    mode: Exclude<TravelMode, 'back'>
    effect: LocationTravelEffect
    /** The "Overgang" time scale. */
    scale: number
    at: number
}

let intent: TravelIntent | null = null
const memoryVisited = new Set<string>()

function readVisited(): Set<string> {
    const storage = getSessionStorage()
    try {
        const raw = storage?.getItem(VISITED_KEY)
        const list = raw ? JSON.parse(raw) as unknown : null
        if (Array.isArray(list)) return new Set([...memoryVisited, ...list.filter((id): id is string => typeof id === 'string')])
    }
    catch {
        // Unreadable storage: the in-memory set still counts.
    }
    return new Set(memoryVisited)
}

/** True when this place was already shown in this session (the repeat visit is short). */
export function hasVisited(id: string): boolean {
    return readVisited().has(id)
}

export function markVisited(id: string): void {
    const visited = readVisited()
    memoryVisited.add(id)
    if (visited.has(id)) return
    visited.add(id)
    try {
        getSessionStorage()?.setItem(VISITED_KEY, JSON.stringify([...visited]))
    }
    catch {
        // Private mode or full storage: the in-memory set keeps working for this page load.
    }
}

/** Effective "reduce motion" without a reactive listener: the app setting, else the OS. */
function prefersReducedMotion(): boolean {
    const explicit = useSettingsStore().reducedMotion
    if (explicit !== null) return explicit
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The "Overgang" time scale (0 = "Direct": no travel at all). */
function transitionScale(): number {
    const store = useView3dStore()
    store.ensureHydrated()
    return (TRANSITION_PROFILES[store.settings.transition] ?? TRANSITION_PROFILES.smooth).scale
}

function locationOf(route: Pick<RouteLocationNormalized, 'params'>) {
    return resolveLocationKey(String(route.params.code ?? ''), allLocations)
}

const preloads = new Map<string, Promise<boolean>>()

/**
 * Starts loading the location screen and its 3D chunk (chip hover, focus or
 * touchstart). Resolves true once both are there; false without WebGL (the
 * screen shows its still fallback and the chip does a plain push, uTVdg 8).
 */
export function preloadLocationTravel(to: RouteLocationRaw, router: Router): Promise<boolean> {
    const resolved = router.resolve(to)
    const path = resolved.path
    const known = preloads.get(path)
    if (known) return known
    const location = locationOf(resolved)
    let promise: Promise<boolean>
    if (!location || !useWebglSupport().supported.value) promise = Promise.resolve(false)
    else {
        const scene = isOnEarth(location)
            ? import('~/components/planet/EarthCanvas.vue')
            : import('~/components/planet/LocationWorldCanvas.vue')
        promise = Promise.all([preloadRouteComponents(path, router), scene]).then(() => true, () => false)
    }
    preloads.set(path, promise)
    return promise
}

/**
 * Plans the travel of a title -> location navigation (called by the
 * view-transition middleware before the View Transition starts). Null means
 * no travel: "Direct", no WebGL, or the screen not ready within 400 ms; the
 * navigation then gets the plain push or crossfade.
 */
export async function planLocationTravel(to: RouteLocationNormalized, router: Router): Promise<TravelIntent | null> {
    intent = null
    const location = locationOf(to)
    if (!location) return null
    const reduced = prefersReducedMotion()
    const scale = transitionScale()
    if (!reduced && scale <= 0) return null
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), TRAVEL_READY_MS)
    })
    const ready = await Promise.race([preloadLocationTravel(to.fullPath, router), timeout])
    clearTimeout(timer)
    if (!ready) return null
    intent = {
        id: location.id,
        mode: reduced ? 'reduced' : hasVisited(location.id) ? 'short' : 'full',
        effect: transitionPresetFor(location, isNameLocked(location, travelViewer())),
        scale,
        at: performance.now(),
    }
    return intent
}

/**
 * A switch between places on the location screen (switcher chip or pin):
 * phases 2 and 3 with the new place's signature, 700 ms. Reduced motion and
 * "Direct" switch at once.
 */
export function planLocationSwitch(to: RouteLocationNormalized, from: RouteLocationNormalized): void {
    intent = null
    const location = locationOf(to)
    const scale = transitionScale()
    // The same place under another key (the canonical alias replace) is no switch.
    if (!location || location.id === locationOf(from)?.id || prefersReducedMotion() || scale <= 0) return
    intent = {
        id: location.id,
        mode: 'switch',
        effect: transitionPresetFor(location, isNameLocked(location, travelViewer())),
        scale,
        at: performance.now(),
    }
}

/** Hands the pending intent to the screen that shows `id` (once). */
export function takeTravelIntent(id: string): TravelIntent | null {
    const pending = intent
    intent = null
    if (!pending || pending.id !== id || performance.now() - pending.at > INTENT_TTL_MS) return null
    return pending
}

function travelViewer() {
    const progress = useProgressStore()
    const settings = useSettingsStore()
    const watched = new Set<string>()
    for (const [slug, status] of progress.statusMap) if (status === 'watched') watched.add(slug)
    return { watched, spoilerFilterOn: settings.spoilerFilter }
}

/** Chip hooks for the Locations block: preload on hover, focus or touchstart. */
export function useLocationTravelPreload() {
    const router = useRouter()
    return (to: RouteLocationRaw) => {
        void preloadLocationTravel(to, router)
    }
}

/** CSS variables the travel drives on the location screen (assets/css/motion.css). */
const FRAME_VARS = {
    scene: '--lg-travel-scene',
    sceneOpacity: '--lg-travel-scene-opacity',
    ui: '--lg-travel-ui',
    fade: '--lg-travel-fade',
} as const

/**
 * Plays a travel run in the live location screen: one requestAnimationFrame
 * clock that writes the frame as CSS variables on `screen` (no re-render per
 * frame) and updates the phase label only when it changes. Skip jumps to the
 * end state; back() plays the reverse from whatever is on screen and
 * resolves when the route may change.
 */
export function useLocationTravel(screen: Readonly<Ref<HTMLElement | null>>) {
    const run = shallowRef<TravelRun | null>(null)
    const phase = ref<TravelPhaseLabel>('done')
    /** The last run's effect, mode and duration (kept after it ends, for the data attributes). */
    const effect = ref<LocationTravelEffect>('none')
    const mode = ref<TravelMode | null>(null)
    const duration = ref<number | null>(null)
    let startedAt = 0
    let frameId = 0
    let lastFrame: TravelFrame = { ...REST_FRAME }
    let onDone: (() => void) | null = null

    /** -1 until the first frame: the clock starts when the page is on screen (the View Transition pauses rendering while it swaps the page). */
    function elapsed(): number {
        return startedAt < 0 ? 0 : performance.now() - startedAt
    }

    function apply(frame: TravelFrame) {
        lastFrame = frame
        const el = screen.value
        if (!el) return
        for (const [key, name] of Object.entries(FRAME_VARS) as [keyof typeof FRAME_VARS, string][]) {
            el.style.setProperty(name, String(Math.round(frame[key] * 1000) / 1000))
        }
    }

    function clearVars() {
        const el = screen.value
        if (el) for (const name of Object.values(FRAME_VARS)) el.style.removeProperty(name)
        lastFrame = { ...REST_FRAME }
    }

    function tick() {
        const current = run.value
        if (!current) return
        if (startedAt < 0) startedAt = performance.now()
        const t = elapsed()
        const label = travelPhaseLabel(current, t)
        if (label !== phase.value) phase.value = label
        if (current.mode === 'back') {
            apply(travelFrame(current, Math.min(t, current.liveMs ?? 0)))
            if (t >= (current.liveMs ?? 0)) {
                const done = onDone
                onDone = null
                done?.()
                // The screen stays on its last frame: the View Transition captures it.
                return
            }
        }
        else {
            apply(travelFrame(current, t))
            if (t >= current.duration) {
                finish()
                return
            }
        }
        frameId = requestAnimationFrame(tick)
    }

    function finish() {
        cancelAnimationFrame(frameId)
        run.value = null
        phase.value = 'done'
        clearVars()
    }

    /** Starts the run of an intent. `sceneMotion: false` for a pin switch on the same globe. */
    function start(next: TravelIntent, options: { sceneMotion?: boolean } = {}) {
        cancelAnimationFrame(frameId)
        const created = createRun(next.mode, { scale: next.scale, signature: next.effect !== 'none', sceneMotion: options.sceneMotion })
        if (created.duration <= 0) {
            finish()
            return
        }
        run.value = created
        effect.value = next.effect
        mode.value = created.mode
        duration.value = created.duration
        startedAt = -1
        phase.value = travelPhaseLabel(created, 0)
        apply(travelFrame(created, 0))
        frameId = requestAnimationFrame(tick)
    }

    /** Tap, click or Esc during the travel: the end state at once (also at 0 ms). */
    function skip() {
        const current = run.value
        if (!current || current.mode === 'back') return
        startedAt = performance.now() - skipTo(current)
        finish()
    }

    /**
     * Back from any point: resolves when the live part of the reverse is done
     * and the route may change (the title page returns in the View
     * Transition). Reduced motion resolves at once: the crossfade is all CSS.
     */
    function back(options: { reduced: boolean, scale: number }): Promise<void> {
        const current = run.value
        const progress = runProgress(current, elapsed())
        cancelAnimationFrame(frameId)
        if (options.reduced) {
            finish()
            return Promise.resolve()
        }
        const reverse = backRun(current ? lastFrame : { ...REST_FRAME }, progress, { scale: options.scale })
        onDone?.()
        run.value = reverse
        effect.value = 'none'
        mode.value = 'back'
        duration.value = reverse.duration
        startedAt = performance.now()
        phase.value = 'back'
        if (!reverse.liveMs) return Promise.resolve()
        return new Promise<void>((resolve) => {
            onDone = resolve
            frameId = requestAnimationFrame(tick)
        })
    }

    /** Signature progress for the signature layer (0..1), or null when it is not on screen. */
    function signatureProgress(): number | null {
        const current = run.value
        if (!current) return null
        const window = signatureWindow(current)
        if (!window) return null
        const t = elapsed()
        if (t >= window.end) return null
        return t <= window.start ? 0 : (t - window.start) / (window.end - window.start)
    }

    onBeforeUnmount(() => {
        cancelAnimationFrame(frameId)
        onDone?.()
        onDone = null
    })

    /** The signature layer is mounted for the whole run of a place that has one. */
    const signatureOn = computed(() => Boolean(run.value && signatureWindow(run.value)))

    return { run, phase, mode, effect, duration, signatureOn, start, skip, back, signatureProgress, finish }
}
