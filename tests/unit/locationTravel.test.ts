import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { transitionPresetFor, type CatalogLocation } from '../../shared/catalog/locations'
import {
    backRun,
    createRun,
    flightSeconds,
    REST_FRAME,
    runProgress,
    signatureWindow,
    skipTo,
    travelFrame,
    travelPhaseLabel,
    TRAVEL_BACK_TITLE_MS,
    TRAVEL_DEPART_MS,
    TRAVEL_MS,
} from '../../app/utils/locationTravel'
import { signatureEnvelope, signatureLayer, SIGNATURE_SPECS } from '../../app/utils/travelPresets'

const asgard: CatalogLocation = {
    id: 'asgard', type: 'realm', parent_code: null, title_slugs: ['thor'], spoiler_after_slug: null, name_spoiler: false, transition_preset: 'asgard',
}
const theVoid: CatalogLocation = {
    id: 'the-void', type: 'dimension', parent_code: null, title_slugs: ['loki'], spoiler_after_slug: 'loki', name_spoiler: true,
}

describe('travel durations (tuvfg, v7xzfp)', () => {
    it('in 1300, repeat 600, switch 700, back 400, reduced 150', () => {
        expect(createRun('full').duration).toBe(1300)
        expect(createRun('short').duration).toBe(600)
        expect(createRun('switch').duration).toBe(700)
        expect(backRun(REST_FRAME, 1).duration).toBe(400)
        expect(createRun('reduced').duration).toBe(150)
    })

    it('match the --lg-dur-travel-* tokens', () => {
        const css = readFileSync(resolve(__dirname, '../../app/assets/css/tokens.css'), 'utf8')
        const token = (name: string) => Number(new RegExp(`--lg-dur-travel-${name}:\\s*(\\d+)ms`).exec(css)?.[1])
        expect(token('in')).toBe(TRAVEL_MS.full)
        expect(token('out')).toBe(TRAVEL_MS.back)
        expect(token('short')).toBe(TRAVEL_MS.short)
        expect(token('switch')).toBe(TRAVEL_MS.switch)
        expect(token('depart')).toBe(TRAVEL_DEPART_MS)
        expect(token('return')).toBe(TRAVEL_BACK_TITLE_MS)
        expect(token('reduced')).toBe(TRAVEL_MS.reduced)
        expect(css).toContain('--lg-ease-travel: cubic-bezier(0.65, 0, 0.35, 1)')
    })

    it('scales with "Overgang" like the camera flights; reduced motion ignores it', () => {
        expect(createRun('full', { scale: 0.55 }).duration).toBe(715)
        expect(createRun('full', { scale: 2 }).duration).toBe(2600)
        expect(createRun('reduced', { scale: 2 }).duration).toBe(150)
        // Back stays the short way, also on cinematic.
        expect(backRun(REST_FRAME, 1, { scale: 2 }).duration).toBe(400)
    })

    it('follows the skeleton phases 0-250, 200-950, 850-1100, 1000-1300', () => {
        const run = createRun('full', { signature: true })
        expect(travelPhaseLabel(run, 0)).toBe('departure')
        expect(travelPhaseLabel(run, 220)).toBe('flight')
        expect(travelPhaseLabel(run, 900)).toBe('arrival')
        expect(travelPhaseLabel(run, 1050)).toBe('panel')
        expect(travelPhaseLabel(run, 1300)).toBe('done')
        expect(signatureWindow(run)).toEqual({ start: 250, end: 850 })
        expect(flightSeconds('full')).toBe(0.75)
    })

    it('starts far away with the UI hidden, overshoots and lands at rest', () => {
        const run = createRun('full', { signature: true })
        const start = travelFrame(run, 0)
        expect(start.scene).toBeCloseTo(0.15)
        expect(start.ui).toBe(0)
        expect(travelFrame(run, 949).scene).toBeCloseTo(1.04, 2)
        expect(travelFrame(run, 950).ui).toBe(0)
        expect(travelFrame(run, 1300)).toEqual(REST_FRAME)
    })
})

describe('skip and back', () => {
    it('skip at 0 ms lands on the end state', () => {
        const run = createRun('full', { signature: true })
        expect(travelFrame(run, skipTo(run))).toEqual(REST_FRAME)
        expect(travelPhaseLabel(run, skipTo(run))).toBe('done')
    })

    it('back mid-flight starts from the frame on screen and is shorter', () => {
        const run = createRun('full', { signature: true })
        const now = travelFrame(run, 600)
        const back = backRun(now, runProgress(run, 600))
        expect(back.mode).toBe('back')
        expect(back.signature).toBe(false)
        expect(back.duration).toBeLessThan(400)
        expect(back.duration).toBeGreaterThanOrEqual(TRAVEL_BACK_TITLE_MS)
        // First frame of the reverse = what was on screen, minus the signature.
        const first = travelFrame(back, 0)
        expect(first.scene).toBeCloseTo(now.scene)
        expect(first.ui).toBeCloseTo(now.ui)
        expect(first.signature).toBeNull()
        // Reversed: the world shrinks away and the panel goes.
        const end = travelFrame(back, back.liveMs!)
        expect(end.scene).toBeLessThan(now.scene)
        expect(end.sceneOpacity).toBe(0)
        expect(travelPhaseLabel(back, 1)).toBe('back')
    })

    it('back from the end state is 400 ms: 200 live, 200 title', () => {
        const back = backRun(REST_FRAME, 1)
        expect(back.liveMs).toBe(200)
        expect(travelFrame(back, 200).ui).toBe(0)
    })
})

describe('repeat visits, reduced motion and locked places', () => {
    it('a repeat visit is short and has no signature', () => {
        const run = createRun('short', { signature: true })
        expect(run.duration).toBe(600)
        expect(run.signature).toBe(false)
        expect(travelFrame(run, 300).signature).toBeNull()
    })

    it('a switch has phases 2 and 3 with the new signature; the UI stays', () => {
        const run = createRun('switch', { signature: true })
        expect(run.signature).toBe(true)
        expect(travelFrame(run, 0).ui).toBe(1)
        expect(travelFrame(run, 250).signature).not.toBeNull()
    })

    it('reduced motion is a 150 ms opacity-only crossfade', () => {
        const run = createRun('reduced', { signature: true })
        expect(run.signature).toBe(false)
        expect(run.sceneMotion).toBe(false)
        const middle = travelFrame(run, 75)
        expect(middle.fade).toBeCloseTo(0.5)
        expect(middle.scene).toBe(1)
        expect(middle.ui).toBe(1)
        expect(middle.signature).toBeNull()
        expect(travelFrame(run, 150)).toEqual(REST_FRAME)
    })

    it('a locked place gets no signature, the others a preset or their type default', () => {
        expect(transitionPresetFor(theVoid, true)).toBe('none')
        expect(signatureLayer('none', 'standard')).toBeNull()
        expect(transitionPresetFor(asgard, false)).toBe('asgard')
        expect(transitionPresetFor(theVoid, false)).toBe('dimension')
        const run = createRun('full', { signature: signatureLayer('none', 'standard') !== null })
        expect(signatureWindow(run)).toBeNull()
    })
})

describe('signature presets (F9pCA)', () => {
    it('has one layer per preset and type default', () => {
        expect(Object.keys(SIGNATURE_SPECS).sort()).toEqual(
            ['asgard', 'construct', 'dimension', 'earth', 'knowhere', 'nidavellir', 'planet', 'quantum', 'realm', 'sakaar', 'titan', 'vormir'],
        )
    })

    it('scales particles with the graphics preset and drops the glow on "Licht"', () => {
        const best = signatureLayer('titan', 'best')!
        const standard = signatureLayer('titan', 'standard')!
        const fast = signatureLayer('titan', 'fast')!
        expect(best.count).toBeGreaterThan(standard.count)
        expect(fast.count).toBeLessThan(standard.count)
        expect(fast.glow).toBe(false)
        expect(standard.glow).toBe(true)
        // Structure (the forge rings) never scales.
        expect(signatureLayer('nidavellir', 'fast')!.count).toBe(SIGNATURE_SPECS.nidavellir.count)
    })

    it('rises to its peak and is gone at the end of the window', () => {
        expect(signatureEnvelope(0)).toBe(0)
        expect(signatureEnvelope(0.4)).toBe(1)
        expect(signatureEnvelope(1)).toBe(0)
    })
})
