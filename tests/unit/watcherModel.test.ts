/**
 * The Watcher's 3D model (public/models/watcher/watcher.glb) is off-centre
 * and floats above y = 0; normaliseModel makes it WATCHER_MODEL_HEIGHT tall,
 * centred on x/z and standing on y = 0. Only the bust shows, large and deep
 * in the background (WATCHER_BUST, watcherBustPlacement); hidden he is a dark
 * shade, and the pointer brings him out (watcherLook, stepReveal).
 */
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import {
    normaliseModel, stepReveal, watcherBustPlacement, watcherIdle, watcherLook,
    WATCHER_BUST, WATCHER_HIDDEN, WATCHER_MODEL_HEIGHT, WATCHER_MODEL_URL, WATCHER_REVEALED, type BoxLike,
} from '~/utils/watcherModel'
import { WATCHER_SPOTS } from '~/utils/watcherSpawn'
import { layoutReach, timelinePositions } from '~/utils/timelineLayout'
import { VIEW3D_SHAPES } from '~/utils/view3d'

/** Box after applying the transform (scale, then offset). */
function apply(box: BoxLike, height = WATCHER_MODEL_HEIGHT) {
    const { scale, offset } = normaliseModel(box, height)
    const min = new Vector3(...box.min).multiplyScalar(scale).add(new Vector3(...offset))
    const max = new Vector3(...box.max).multiplyScalar(scale).add(new Vector3(...offset))
    return new Box3(min, max)
}

describe('normaliseModel', () => {
    // Bounding box of the delivered Sketchfab export (world space, metres).
    const delivered: BoxLike = { min: [-0.66, 0.45, -0.57], max: [0.95, 2.21, 0.25] }

    it('scales the delivered model to the expected height', () => {
        const box = apply(delivered)
        expect(box.max.y - box.min.y).toBeCloseTo(WATCHER_MODEL_HEIGHT, 6)
        expect(normaliseModel(delivered).scale).toBeCloseTo(WATCHER_MODEL_HEIGHT / 1.76, 6)
    })

    it('grounds it on y = 0 and centres it on x and z', () => {
        const box = apply(delivered)
        expect(box.min.y).toBeCloseTo(0, 6)
        expect((box.min.x + box.max.x) / 2).toBeCloseTo(0, 6)
        expect((box.min.z + box.max.z) / 2).toBeCloseTo(0, 6)
    })

    it('puts the hit-sphere centre (half the height) in the middle of the figure', () => {
        const box = apply(delivered)
        expect((box.min.y + box.max.y) / 2).toBeCloseTo(WATCHER_MODEL_HEIGHT / 2, 6)
    })

    it('works for tiny exports (centimetre scale) and boxes below the origin', () => {
        const tiny: BoxLike = { min: [-0.0099, -0.003, -0.0057], max: [0.0099, 0.0266, 0.0035] }
        const box = apply(tiny)
        expect(box.min.y).toBeCloseTo(0, 6)
        expect(box.max.y).toBeCloseTo(WATCHER_MODEL_HEIGHT, 6)
    })

    it('leaves a flat (zero-height) box at scale 1 instead of dividing by zero', () => {
        expect(normaliseModel({ min: [0, 1, 0], max: [1, 1, 1] }).scale).toBe(1)
    })
})

describe('watcherIdle', () => {
    it('breathes and bobs gently', () => {
        for (let t = 0; t < 20; t += 0.37) {
            const { breath, bob } = watcherIdle(t, true)
            expect(Math.abs(breath - 1)).toBeLessThanOrEqual(0.012)
            expect(Math.abs(bob)).toBeLessThanOrEqual(0.03)
        }
    })

    it('stands still under reduced motion', () => {
        expect(watcherIdle(3.3, false)).toEqual({ breath: 1, bob: 0 })
    })
})

describe('the bust', () => {
    it('shows the head and shoulders only: the cut lies between the feet and the top', () => {
        expect(WATCHER_BUST.fadeTo).toBeGreaterThan(WATCHER_MODEL_HEIGHT * 0.4)
        expect(WATCHER_BUST.fadeFrom).toBeGreaterThan(WATCHER_BUST.fadeTo)
        expect(WATCHER_BUST.fadeFrom).toBeLessThan(WATCHER_MODEL_HEIGHT)
        expect(WATCHER_BUST.centre).toBeGreaterThan(WATCHER_BUST.fadeFrom)
        expect(WATCHER_BUST.centre).toBeLessThan(WATCHER_MODEL_HEIGHT)
    })

    it('stands deep in the background, in the direction of its spawn spot', () => {
        for (const spots of Object.values(WATCHER_SPOTS)) {
            for (const spot of spots) {
                const { position, scale } = watcherBustPlacement(spot)
                expect(scale).toBe(WATCHER_BUST.scale)
                expect(Math.hypot(position[0], position[2])).toBeCloseTo(WATCHER_BUST.distance, 6)
                expect(Math.hypot(position[0], position[2])).toBeGreaterThan(Math.hypot(spot[0], spot[2]) * 2)
                expect(Math.atan2(position[0], position[2])).toBeCloseTo(Math.atan2(spot[0], spot[2]), 6)
                // The middle of the bust lies `drop` below the spot's height.
                expect(position[1] + scale * WATCHER_BUST.centre).toBeCloseTo(spot[1] - WATCHER_BUST.drop, 6)
            }
        }
    })

    it('stands far behind the rim of every timeline layout, always at his own size', () => {
        for (const shape of VIEW3D_SHAPES) {
            for (const count of [68, 61]) {
                const radius = layoutReach(timelinePositions(shape, count))
                for (const spot of Object.values(WATCHER_SPOTS).flat()) {
                    for (const depth of [undefined, 0, 0.37, 1]) {
                        const { position, scale } = watcherBustPlacement(spot, radius, depth)
                        // Never near a card: well behind the rim of the layout.
                        expect(Math.hypot(position[0], position[2])).toBeGreaterThan(radius + WATCHER_BUST.nearClearance - 1e-6)
                        // True to scale: the distance never changes his size.
                        expect(scale).toBe(WATCHER_BUST.scale)
                    }
                }
            }
        }
    })

    it('an unforced spawn stands at its own depth: near and large, or far away and small', () => {
        const spot = WATCHER_SPOTS.universe[2]!
        const reach = (depth?: number) => {
            const { position, scale } = watcherBustPlacement(spot, 0, depth)
            return { distance: Math.hypot(position[0], position[2]), middle: position[1] + scale * WATCHER_BUST.centre }
        }
        const near = reach(0)
        const far = reach(1)
        expect(near.distance).toBeCloseTo(WATCHER_BUST.nearDistance, 6)
        expect(far.distance).toBeCloseTo(WATCHER_BUST.farDistance, 6)
        // A little lower in the scene far away: seen from above he still shows higher on screen.
        expect(near.middle - far.middle).toBeCloseTo(WATCHER_BUST.sink, 6)
        // Nearer than the designed place, and further: he looks larger and smaller than there.
        expect(near.distance).toBeLessThan(reach().distance)
        expect(far.distance).toBeGreaterThan(reach().distance * 2)
        // Steadily further in between, and clamped outside 0..1.
        let last = near
        for (const depth of [0.2, 0.4, 0.6, 0.8, 1]) {
            const next = reach(depth)
            expect(next.distance).toBeGreaterThan(last.distance)
            expect(next.middle).toBeLessThanOrEqual(last.middle)
            // Seen from a camera above the scene (the overview), further away is higher on screen.
            const camera = { height: 13, back: 45 }
            const angle = (at: typeof next) => Math.atan2(at.middle - camera.height, at.distance + camera.back)
            expect(angle(next)).toBeGreaterThan(angle(last))
            last = next
        }
        expect(reach(-3)).toEqual(near)
        expect(reach(7)).toEqual(far)
        // The direction stays the spot's.
        const { position } = watcherBustPlacement(spot, 0, 0.5)
        expect(Math.atan2(position[0], position[2])).toBeCloseTo(Math.atan2(spot[0], spot[2]), 6)
    })

    it('a wide layout leaves no room nearer than its rim: every depth stands behind it', () => {
        const radius = 400
        const near = watcherBustPlacement(WATCHER_SPOTS.universe[0]!, radius, 0)
        const far = watcherBustPlacement(WATCHER_SPOTS.universe[0]!, radius, 1)
        expect(Math.hypot(near.position[0], near.position[2])).toBeCloseTo(radius + WATCHER_BUST.nearClearance, 6)
        expect(Math.hypot(far.position[0], far.position[2])).toBeCloseTo(radius + WATCHER_BUST.nearClearance, 6)
    })

    it('still gets a place when the spot is right above the centre', () => {
        const { position } = watcherBustPlacement([0, 12, 0])
        expect(position[0]).toBe(0)
        expect(position[2]).toBe(-WATCHER_BUST.distance)
    })
})

describe('watcherLook', () => {
    it('hides him at 0 and brings him out at 1, clamped outside that range', () => {
        expect(watcherLook(0)).toEqual(WATCHER_HIDDEN)
        expect(watcherLook(1)).toEqual(WATCHER_REVEALED)
        expect(watcherLook(-2)).toEqual(WATCHER_HIDDEN)
        expect(watcherLook(5)).toEqual(WATCHER_REVEALED)
    })

    it('hidden means dark: hardly any front light, and more haze than revealed', () => {
        expect(WATCHER_HIDDEN.key).toBe(0)
        expect(WATCHER_HIDDEN.fill).toBeLessThan(0.1)
        expect(WATCHER_HIDDEN.haze).toBeGreaterThan(WATCHER_REVEALED.haze)
        expect(WATCHER_HIDDEN.eyes).toBeLessThan(WATCHER_REVEALED.eyes)
        expect(WATCHER_HIDDEN.rim).toBeLessThan(WATCHER_REVEALED.rim)
    })

    it('never shows full colour: he stays a shade when revealed', () => {
        expect(WATCHER_HIDDEN.colour).toBe(0)
        expect(WATCHER_REVEALED.colour).toBeLessThan(0.5)
    })

    it('moves every value steadily in between', () => {
        const half = watcherLook(0.5)
        expect(half.key).toBeCloseTo(WATCHER_REVEALED.key / 2, 6)
        expect(half.fill).toBeGreaterThan(WATCHER_HIDDEN.fill)
        expect(half.fill).toBeLessThan(WATCHER_REVEALED.fill)
        expect(half.haze).toBeLessThan(WATCHER_HIDDEN.haze)
    })
})

describe('stepReveal', () => {
    it('comes out quickly and sinks back slowly', () => {
        const out = stepReveal(0, true, 0.1)
        const back = 1 - stepReveal(1, false, 0.1)
        expect(out).toBeGreaterThan(back)
        expect(out).toBeGreaterThan(0.4)
        expect(back).toBeLessThan(0.2)
    })

    it('arrives exactly and stays within 0 and 1', () => {
        let reveal = 0
        for (let i = 0; i < 120; i++) reveal = stepReveal(reveal, true, 1 / 60)
        expect(reveal).toBe(1)
        for (let i = 0; i < 600; i++) reveal = stepReveal(reveal, false, 1 / 60)
        expect(reveal).toBe(0)
        expect(stepReveal(0.3, true, 10)).toBe(1)
    })

    it('does not move without time', () => {
        expect(stepReveal(0.4, true, 0)).toBe(0.4)
        expect(stepReveal(0.4, false, -1)).toBe(0.4)
    })
})

describe('the optimised asset', () => {
    const file = resolve(import.meta.dirname, '../../public', `.${WATCHER_MODEL_URL}`)

    it('stays well under 600 KB', () => {
        expect(statSync(file).size).toBeLessThan(600 * 1024)
    })

    it('needs no decoder the app does not ship (no meshopt or Draco), and keeps its credits', () => {
        const glb = readFileSync(file)
        const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as {
            extensionsRequired?: string[]
            asset: { extras?: { license?: string, source?: string } }
        }
        expect(json.extensionsRequired ?? []).not.toContain('EXT_meshopt_compression')
        expect(json.extensionsRequired ?? []).not.toContain('KHR_draco_mesh_compression')
        expect(json.asset.extras?.license).toMatch(/CC-BY-4\.0/)
        expect(json.asset.extras?.source).toContain('sketchfab.com/3d-models/watchertexturedrigged')
    })
})
