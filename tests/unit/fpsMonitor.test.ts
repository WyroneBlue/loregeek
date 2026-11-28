/**
 * "Loopt het stroef?" (3D settings v3): the frame-rate monitor reports once
 * after a whole slow window past the warm-up, and the hint respects "Snel",
 * the 30-day snooze and test builds.
 */
import { describe, expect, it } from 'vitest'
import { createFpsMonitor, FPS_HINT_SNOOZE_DAYS, fpsHintAllowed } from '~/utils/fpsMonitor'

/** Feeds `seconds` worth of frames at `fps`; returns true if the monitor reported. */
function run(monitor: ReturnType<typeof createFpsMonitor>, fps: number, seconds: number): boolean {
    let reported = false
    const delta = 1 / fps
    for (let t = 0; t < seconds; t += delta) {
        if (monitor.sample(delta)) reported = true
    }
    return reported
}

describe('createFpsMonitor', () => {
    it('reports a scene below 30 fps after the 3 s warm-up and one 4 s window', () => {
        const monitor = createFpsMonitor()
        expect(run(monitor, 20, 6.9)).toBe(false)
        expect(run(monitor, 20, 0.3)).toBe(true)
    })

    it('never reports a smooth scene', () => {
        expect(run(createFpsMonitor(), 60, 60)).toBe(false)
        expect(run(createFpsMonitor(), 30, 60)).toBe(false)
    })

    it('ignores a slow warm-up (shader compiles, uploads)', () => {
        const monitor = createFpsMonitor()
        expect(run(monitor, 5, 3)).toBe(false)
        expect(run(monitor, 60, 20)).toBe(false)
    })

    it('reports only once', () => {
        const monitor = createFpsMonitor()
        expect(run(monitor, 15, 8)).toBe(true)
        expect(run(monitor, 15, 20)).toBe(false)
    })

    it('a long frame (tab switch, pause) restarts the window', () => {
        const monitor = createFpsMonitor()
        run(monitor, 60, 3)
        expect(run(monitor, 20, 3.5)).toBe(false)
        expect(monitor.sample(1.5)).toBe(false)
        // The window starts again: 3.5 s more is not yet a whole window.
        expect(run(monitor, 20, 3.5)).toBe(false)
        expect(run(monitor, 20, 1)).toBe(true)
    })

    it('still reports a scene below 4 fps (frames up to 1 s count)', () => {
        const monitor = createFpsMonitor()
        run(monitor, 60, 3)
        expect(run(monitor, 3, 4.5)).toBe(true)
    })

    it('resetWindow drops the frames counted so far', () => {
        const monitor = createFpsMonitor()
        run(monitor, 60, 3)
        run(monitor, 20, 3.9)
        monitor.resetWindow()
        expect(run(monitor, 20, 3.9)).toBe(false)
    })

    it('an infinite minimum counts every window as slow (forced test hook)', () => {
        const monitor = createFpsMonitor({ minFps: Number.POSITIVE_INFINITY })
        expect(run(monitor, 60, 7.1)).toBe(true)
    })
})

describe('fpsHintAllowed', () => {
    const now = new Date('2026-11-27T12:00:00Z')
    const base = { graphics: 'standard', lastShown: null, now, testBuild: false, forced: false }

    it('watches on best and standard, never on fast', () => {
        expect(fpsHintAllowed(base)).toBe(true)
        expect(fpsHintAllowed({ ...base, graphics: 'best' })).toBe(true)
        expect(fpsHintAllowed({ ...base, graphics: 'fast' })).toBe(false)
    })

    it('snoozes 30 days after the hint was shown', () => {
        const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
        expect(FPS_HINT_SNOOZE_DAYS).toBe(30)
        expect(fpsHintAllowed({ ...base, lastShown: daysAgo(29) })).toBe(false)
        expect(fpsHintAllowed({ ...base, lastShown: daysAgo(31) })).toBe(true)
        expect(fpsHintAllowed({ ...base, lastShown: 'not a date' })).toBe(true)
    })

    it('skips test builds unless ?fpsHint=1', () => {
        expect(fpsHintAllowed({ ...base, testBuild: true })).toBe(false)
        expect(fpsHintAllowed({ ...base, testBuild: true, forced: true })).toBe(true)
        expect(fpsHintAllowed({ ...base, testBuild: true, forced: true, graphics: 'fast' })).toBe(false)
    })
})
