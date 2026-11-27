/**
 * The Watcher's 3D model (public/models/watcher/watcher.glb) is off-centre
 * and floats above y = 0; normaliseModel makes it WATCHER_MODEL_HEIGHT tall,
 * centred on x/z and standing on y = 0, so the spawn spots and the hit sphere
 * at y + scale * 2 (TheWatcher.vue) fit it as they fitted the old model.
 */
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { normaliseModel, watcherIdle, WATCHER_MODEL_HEIGHT, WATCHER_MODEL_URL, type BoxLike } from '~/utils/watcherModel'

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
