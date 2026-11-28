/**
 * "Loopt het stroef?" (3D settings v3): watches the frame times of a 3D
 * scene and reports once when it runs below MIN_FPS for a whole window, so
 * the scene can suggest the "Licht" graphics preset. Pure: frame deltas in,
 * a yes/no out, so the logic is unit-tested without WebGL.
 */

export interface FpsMonitorOptions {
    /** Frames per second below which a window counts as slow. */
    minFps: number
    /** Length of one measuring window in seconds. */
    windowSeconds: number
    /** Seconds ignored after mounting (shader compiles, texture uploads). */
    warmupSeconds: number
    /**
     * A frame longer than this (seconds) restarts the window: a tab switch,
     * a modal or a GC pause says nothing about the scene's own cost. Frames
     * up to it count as (slow) frames, so a scene under 4 fps still reports.
     */
    maxDelta: number
}

export const FPS_MONITOR_DEFAULTS: Readonly<FpsMonitorOptions> = Object.freeze({
    minFps: 30,
    windowSeconds: 4,
    warmupSeconds: 3,
    maxDelta: 1,
})

/** Days the hint stays away after it was shown once. */
export const FPS_HINT_SNOOZE_DAYS = 30
/** How long the hint toast stays (ms); longer than a normal toast, it asks for a choice. */
export const FPS_HINT_DURATION_MS = 10_000

export interface FpsMonitor {
    /** Feeds one frame; true exactly once, at the end of the first slow window. */
    sample(delta: number): boolean
    /** Restarts the current window (e.g. while the tab is hidden). */
    resetWindow(): void
}

export function createFpsMonitor(options: Partial<FpsMonitorOptions> = {}): FpsMonitor {
    const { minFps, windowSeconds, warmupSeconds, maxDelta } = { ...FPS_MONITOR_DEFAULTS, ...options }
    let warm = 0
    let windowTime = 0
    let frames = 0
    let reported = false

    function resetWindow() {
        windowTime = 0
        frames = 0
    }

    function sample(delta: number): boolean {
        if (reported || !Number.isFinite(delta) || delta <= 0) return false
        if (warm < warmupSeconds) {
            warm += delta
            return false
        }
        if (delta > maxDelta) {
            resetWindow()
            return false
        }
        windowTime += delta
        frames++
        if (windowTime < windowSeconds) return false
        const fps = frames / windowTime
        resetWindow()
        if (fps >= minFps) return false
        reported = true
        return true
    }

    return { sample, resetWindow }
}

export interface FpsHintContext {
    /** Current graphics preset; nothing to suggest when it is already "Licht". */
    graphics: string
    /** ISO time the hint was last shown, or null. */
    lastShown: string | null
    now: Date
    /** Automated test build (runtimeConfig public.nativeStub). */
    testBuild: boolean
    /** `?fpsHint=1`: test builds show the hint too. */
    forced: boolean
}

/** Whether a scene should watch its frame rate for the hint at all. */
export function fpsHintAllowed(context: FpsHintContext): boolean {
    if (context.graphics === 'fast') return false
    if (context.testBuild && !context.forced) return false
    if (context.lastShown && !context.forced) {
        const shown = Date.parse(context.lastShown)
        if (Number.isFinite(shown) && context.now.getTime() - shown < FPS_HINT_SNOOZE_DAYS * 86_400_000) return false
    }
    return true
}
