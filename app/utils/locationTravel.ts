/**
 * Travel from a title page to a location screen (design tuvfg "Naar een
 * locatie", presets F9pCA, tokens v7xzfp). A pure timeline: which mode a
 * navigation plays, how long it takes, how far every phase is at a moment,
 * and what the live page shows then (scene scale and opacity, the UI, the
 * signature layer, the reduced-motion fade). Skip jumps to the end state from
 * the very first frame; Back starts from whatever is on screen.
 *
 * The departure itself (the title page going out) is a View Transition in
 * assets/css/motion.css; everything after it runs in the live page
 * (useLocationTravel).
 */

export type TravelMode = 'full' | 'short' | 'switch' | 'back' | 'reduced'

/** Base durations (ms) per mode; mirrored by the --lg-dur-travel-* tokens in tokens.css. */
export const TRAVEL_MS: Readonly<Record<TravelMode, number>> = Object.freeze({
    full: 1300,
    short: 600,
    switch: 700,
    back: 400,
    reduced: 150,
})

/** The departure: the title page goes out inside the View Transition (--lg-dur-travel-depart). */
export const TRAVEL_DEPART_MS = 250
/** The end of Back that runs as a View Transition: the title page returns (--lg-dur-travel-return). */
export const TRAVEL_BACK_TITLE_MS = 200

/** --lg-ease-travel (camera), --lg-ease-out (UI), --lg-ease-in (things leaving). */
export const TRAVEL_EASE = [0.65, 0, 0.35, 1] as const
export const UI_EASE_OUT = [0.32, 0.72, 0, 1] as const
export const UI_EASE_IN = [0.42, 0, 1, 1] as const

export type TravelPhase = 'departure' | 'flight' | 'signature' | 'arrival' | 'panel' | 'fade'

interface PhaseWindow {
    start: number
    end: number
}

/**
 * Phase windows in ms of the base duration (skeleton tuvfg: 0-250, 200-950,
 * signature 250-850, 850-1100, 1000-1300). A repeat visit is departure and
 * flight without the signature; a switch between places is phases 2 and 3
 * with the new place's signature. Back has no windows here: see backRun.
 */
const PHASES: Readonly<Record<Exclude<TravelMode, 'back'>, Partial<Record<TravelPhase, PhaseWindow>>>> = {
    full: {
        departure: { start: 0, end: 250 },
        flight: { start: 200, end: 950 },
        signature: { start: 250, end: 850 },
        arrival: { start: 850, end: 1100 },
        panel: { start: 1000, end: 1300 },
    },
    short: {
        departure: { start: 0, end: 250 },
        flight: { start: 150, end: 450 },
        arrival: { start: 400, end: 520 },
        panel: { start: 450, end: 600 },
    },
    switch: {
        flight: { start: 0, end: 450 },
        signature: { start: 50, end: 450 },
        arrival: { start: 400, end: 700 },
    },
    reduced: {
        fade: { start: 0, end: 150 },
    },
}

/** What the live page shows at a moment of the travel. */
export interface TravelFrame {
    /** Scale of the scene layer (0.15 far away, 1.04 overshoot, 1 at rest). */
    scene: number
    sceneOpacity: number
    /** Back button, switcher and panel: 0 hidden, 1 in place. */
    ui: number
    /** Progress of the signature layer (0..1), or null when it is not on screen. */
    signature: number | null
    /** Opacity of the whole screen (the reduced-motion crossfade). */
    fade: number
}

/** The end state: the world in place, the panel in, no signature. */
export const REST_FRAME: Readonly<TravelFrame> = Object.freeze({ scene: 1, sceneOpacity: 1, ui: 1, signature: null, fade: 1 })

/** Scene scale at the start of the flight: far away, or half-way for a switch between places. */
const SCENE_START = { full: 0.15, short: 0.15, switch: 0.6 } as const
const SCENE_OVERSHOOT = 1.04
/** Where the world goes on the way back. */
const SCENE_BACK = 0.4

export interface TravelRun {
    mode: TravelMode
    /** Total duration in ms (0 = already at the end state). */
    duration: number
    /** Time scale of the windows: the "Overgang" setting (smooth 1, swift 0.55, cinematic 2). */
    k: number
    /** The place has its own signature layer (none for a locked place or a repeat visit). */
    signature: boolean
    /** The scene layer scales in (false for a pin switch on the same globe, which flies itself). */
    sceneMotion: boolean
    /** Back only: what was on screen when Back started. */
    from?: TravelFrame
    /** Back only: the part that plays in the live page before the route changes (ms). */
    liveMs?: number
}

export interface TravelRunOptions {
    /** The "Overgang" time scale (TRANSITION_PROFILES[...].scale). Ignored for reduced motion. */
    scale?: number
    signature?: boolean
    sceneMotion?: boolean
}

/**
 * A new travel run. A repeat visit never shows a signature (design cWnwF);
 * reduced motion is a 150 ms opacity crossfade whatever the transition
 * setting says (recorded exception LlpRf / YQVcO).
 */
export function createRun(mode: Exclude<TravelMode, 'back'>, options: TravelRunOptions = {}): TravelRun {
    const k = mode === 'reduced' ? 1 : Math.max(0, options.scale ?? 1)
    return {
        mode,
        duration: Math.round(TRAVEL_MS[mode] * k),
        k,
        signature: mode !== 'reduced' && mode !== 'short' && options.signature === true && PHASES[mode].signature !== undefined,
        sceneMotion: mode !== 'reduced' && options.sceneMotion !== false,
    }
}

function clamp01(value: number): number {
    return value <= 0 ? 0 : value >= 1 ? 1 : value
}

/** CSS cubic-bezier(x1, y1, x2, y2) as a function of linear progress. */
export function cubicBezier([x1, y1, x2, y2]: readonly [number, number, number, number]): (t: number) => number {
    const ax = 3 * x1 - 3 * x2 + 1
    const bx = 3 * x2 - 6 * x1
    const cx = 3 * x1
    const ay = 3 * y1 - 3 * y2 + 1
    const by = 3 * y2 - 6 * y1
    const cy = 3 * y1
    const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s
    const sampleY = (s: number) => ((ay * s + by) * s + cy) * s
    const slopeX = (s: number) => (3 * ax * s + 2 * bx) * s + cx
    return (t: number) => {
        const x = clamp01(t)
        if (x === 0 || x === 1) return x
        let s = x
        for (let i = 0; i < 6; i++) {
            const error = sampleX(s) - x
            if (Math.abs(error) < 1e-5) break
            const slope = slopeX(s)
            if (Math.abs(slope) < 1e-6) break
            s -= error / slope
        }
        s = clamp01(s)
        return sampleY(s)
    }
}

export const easeTravel = cubicBezier(TRAVEL_EASE)
export const easeOut = cubicBezier(UI_EASE_OUT)
export const easeIn = cubicBezier(UI_EASE_IN)

/**
 * Linear progress (0..1) of one phase at `elapsed` ms. A phase the mode does
 * not have counts as done (1): its part of the end state is already there.
 */
export function phaseProgress(run: TravelRun, phase: TravelPhase, elapsed: number): number {
    if (run.mode === 'back') return elapsed >= run.duration ? 1 : 0
    const window = PHASES[run.mode][phase]
    if (!window) return 1
    const start = window.start * run.k
    const end = window.end * run.k
    if (elapsed >= end) return 1
    if (elapsed <= start) return 0
    return (elapsed - start) / (end - start)
}

/** True when the mode has this phase (the signature layer only mounts when it does). */
export function hasPhase(mode: TravelMode, phase: TravelPhase): boolean {
    return mode !== 'back' && PHASES[mode][phase] !== undefined
}

/** The signature window of a run in ms (start, end), or null without a signature. */
export function signatureWindow(run: TravelRun): PhaseWindow | null {
    if (!run.signature || run.mode === 'back') return null
    const window = PHASES[run.mode].signature
    return window ? { start: window.start * run.k, end: window.end * run.k } : null
}

/** The frame of the live page `elapsed` ms into a run. */
export function travelFrame(run: TravelRun, elapsed: number): TravelFrame {
    if (elapsed >= run.duration && run.mode !== 'back') return { ...REST_FRAME }
    if (run.mode === 'back') return backFrame(run, elapsed)
    if (run.mode === 'reduced') return { ...REST_FRAME, fade: phaseProgress(run, 'fade', elapsed) }

    const flightRaw = phaseProgress(run, 'flight', elapsed)
    const flight = easeTravel(flightRaw)
    const arrival = easeOut(phaseProgress(run, 'arrival', elapsed))
    let scene = 1
    let sceneOpacity = 1
    if (run.sceneMotion) {
        const start = SCENE_START[run.mode]
        scene = flightRaw < 1 ? start + (SCENE_OVERSHOOT - start) * flight : SCENE_OVERSHOOT - (SCENE_OVERSHOOT - 1) * arrival
        sceneOpacity = easeOut(clamp01(flightRaw / 0.35))
    }
    const signatureRaw = run.signature ? phaseProgress(run, 'signature', elapsed) : 1
    return {
        scene,
        sceneOpacity,
        ui: hasPhase(run.mode, 'panel') ? easeOut(phaseProgress(run, 'panel', elapsed)) : 1,
        signature: run.signature && signatureRaw < 1 ? signatureRaw : null,
        fade: 1,
    }
}

/** The label for <… data-travel-phase>: the latest phase that is running, or "done". */
export type TravelPhaseLabel = 'departure' | 'flight' | 'arrival' | 'panel' | 'fade' | 'back' | 'done'

export function travelPhaseLabel(run: TravelRun | null, elapsed: number): TravelPhaseLabel {
    if (!run || elapsed >= run.duration) return 'done'
    if (run.mode === 'back') return 'back'
    if (run.mode === 'reduced') return 'fade'
    const order: ('panel' | 'arrival' | 'flight' | 'departure')[] = ['panel', 'arrival', 'flight', 'departure']
    for (const phase of order) {
        const window = PHASES[run.mode][phase]
        if (window && elapsed >= window.start * run.k) return phase
    }
    return 'departure'
}

/**
 * Skip (tap, click or Esc): the elapsed time that shows the end state. Works
 * from the very first frame, so skipping at 0 ms lands at once.
 */
export function skipTo(run: TravelRun): number {
    return run.duration
}

/** How far an incoming run is (0..1 of its duration; 1 when done or absent). */
export function runProgress(run: TravelRun | null, elapsed: number): number {
    if (!run || run.duration <= 0 || run.mode === 'back') return 1
    return clamp01(elapsed / run.duration)
}

/**
 * Back from any point (back button, system Back or Esc at rest): reversed,
 * at most 400 ms, never a signature. The live page plays the first part
 * (panel down, world away) starting from `from`; the last 200 ms are the
 * title page returning in the View Transition. Mid-flight there is less to
 * undo, so the live part shrinks with the progress of the incoming run.
 * Reduced motion: the same 150 ms crossfade as on the way in.
 */
export function backRun(from: TravelFrame, progress: number, options: { scale?: number, reduced?: boolean } = {}): TravelRun {
    if (options.reduced) return { ...createRun('reduced'), from }
    // Back is the short way: never longer than 400 ms, also on "cinematic".
    const k = Math.min(1, Math.max(0, options.scale ?? 1))
    const liveMs = Math.round((TRAVEL_MS.back - TRAVEL_BACK_TITLE_MS) * k * clamp01(progress))
    return {
        mode: 'back',
        duration: liveMs + Math.round(TRAVEL_BACK_TITLE_MS * k),
        k,
        signature: false,
        sceneMotion: true,
        from: { ...from, signature: null },
        liveMs,
    }
}

function backFrame(run: TravelRun, elapsed: number): TravelFrame {
    const from = run.from ?? REST_FRAME
    const live = run.liveMs ?? 0
    // Panel down over the whole live part (ease-in), the world shrinks away over its last three quarters.
    const panel = live > 0 ? easeIn(clamp01(elapsed / live)) : 1
    const world = live > 0 ? easeIn(clamp01((elapsed - live * 0.25) / (live * 0.75))) : 1
    return {
        scene: from.scene + (SCENE_BACK - from.scene) * world,
        sceneOpacity: from.sceneOpacity * (1 - world),
        ui: from.ui * (1 - panel),
        signature: null,
        fade: from.fade,
    }
}

/**
 * Base length of the flight phase in seconds (unscaled): what the Earth globe
 * hands to its own camera flight, which applies the "Overgang" scale itself
 * (flightProfile). 0 for a mode without a flight.
 */
export function flightSeconds(mode: TravelMode): number {
    if (mode === 'back' || mode === 'switch') return 0
    const window = PHASES[mode].flight
    return window ? (window.end - window.start) / 1000 : 0
}
