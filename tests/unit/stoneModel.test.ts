/**
 * The collectibles as 3D models (utils/stoneModel.ts): where a seed hides
 * one in a scene (never between the cards, peeking out from behind a world's
 * rim, always reachable on the globe), how much it shows (stoneLook), and the model file of the built-in
 * stones itself (public/models/stones/infinity-stones.glb, used unmodified,
 * CC BY 4.0), read through the node every collectible names.
 */
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { describe, expect, it } from 'vitest'
import { DEFAULT_COLLECTIBLES } from '#shared/catalog'
import {
    blockedBySphere, buildStone, clampStoneSeed, glintTint, modelSource, normaliseStone, parseStoneSeed, rollStoneSeed, stoneIdle,
    stoneLook, stonePlacement, STONE_EARTH, STONE_HIDDEN, STONE_LOCATION, STONE_REVEALED, STONE_SPACE,
    type StoneSeed,
} from '~/utils/stoneModel'
import { seededRandom } from '~/utils/watcherSpawn'
import { layoutReach, timelinePositions } from '~/utils/timelineLayout'
import { VIEW3D_SHAPES } from '~/utils/view3d'

/** A grid of seeds over the whole 0..1 cube, corners included. */
function seedGrid(steps = 4): StoneSeed[] {
    const values = Array.from({ length: steps + 1 }, (_, i) => i / steps)
    return values.flatMap(turn => values.flatMap(depth => values.map(height => ({ turn, depth, height }))))
}

const flat = (p: readonly number[]) => Math.hypot(p[0]!, p[2]!)
const xyz = (p: readonly number[]) => ({ x: p[0]!, y: p[1]!, z: p[2]! })

describe('stonePlacement: the 3D timeline', () => {
    it('always stands outside every timeline layout, at least the clearance beyond the rim', () => {
        for (const shape of VIEW3D_SHAPES) {
            for (const count of [68, 61, 12]) {
                const radius = layoutReach(timelinePositions(shape, count))
                for (const scene of ['universe'] as const) {
                    for (const seed of seedGrid(3)) {
                        const { position, size } = stonePlacement(scene, seed, radius)
                        const distance = flat(position)
                        expect(distance).toBeGreaterThanOrEqual(radius + STONE_SPACE.clearance - 1e-6)
                        expect(distance).toBeLessThanOrEqual(radius + STONE_SPACE.clearance + STONE_SPACE.depth + 1e-6)
                        expect(size).toBe(STONE_SPACE.size)
                    }
                }
            }
        }
    })

    it('turns a full circle, goes deeper with depth and higher with height', () => {
        const at = (seed: StoneSeed) => stonePlacement('universe', seed, 30).position
        // turn follows the camera orbit: x = sin, z = cos.
        expect(at({ turn: 0, depth: 0, height: 0 })[0]).toBeCloseTo(0, 6)
        expect(at({ turn: 0, depth: 0, height: 0 })[2]).toBeCloseTo(40, 6)
        expect(at({ turn: 0.25, depth: 0, height: 0 })[0]).toBeCloseTo(40, 6)
        expect(at({ turn: 0.5, depth: 0, height: 0 })[2]).toBeCloseTo(-40, 6)
        expect(flat(at({ turn: 0.3, depth: 1, height: 0 }))).toBeCloseTo(30 + 10 + 35, 6)
        expect(at({ turn: 0.3, depth: 0.5, height: 0 })[1]).toBeCloseTo(-6, 6)
        expect(at({ turn: 0.3, depth: 0.5, height: 1 })[1]).toBeCloseTo(12, 6)
        expect(at({ turn: 0.3, depth: 0.5, height: 0.5 })[1]).toBeCloseTo(3, 6)
    })
})

describe('stonePlacement: a location screen', () => {
    const R = STONE_LOCATION.worldRadius
    /** Angle between the view axis and a point, seen from a camera on the axis at distance `d` (LocationWorldScene.vue). */
    const angleFrom = (d: number, p: readonly number[]) => Math.atan2(Math.hypot(p[0]!, p[1]!), d - p[2]!)

    it('stands just outside the world\'s rim, behind its centre, never in front of it', () => {
        for (const seed of seedGrid()) {
            const { position, size } = stonePlacement('location', seed)
            const fromAxis = Math.hypot(position[0], position[1])
            expect(fromAxis).toBeGreaterThanOrEqual(R * STONE_LOCATION.rimNearest - 1e-9)
            expect(fromAxis).toBeLessThanOrEqual(R * STONE_LOCATION.rimFarthest + 1e-9)
            expect(position[2]).toBeCloseTo(-STONE_LOCATION.behind, 9)
            // It never pokes into the world itself.
            expect(Math.hypot(...position) - size / 2).toBeGreaterThan(R)
            expect(size).toBe(STONE_LOCATION.size)
        }
    })

    it('is half behind the rim at every zoom the screen allows: part hidden by the world, part in view', () => {
        // From the closest zoom (about 5) to a far one on a phone with a tall panel (about 35).
        for (const distance of [5, 6, 8, 10, 14, 20, 35]) {
            const rim = Math.asin(R / distance)
            for (const seed of seedGrid()) {
                const { position, size } = stonePlacement('location', seed)
                const centre = angleFrom(distance, position)
                const radius = Math.atan2(size / 2, distance - position[2])
                expect(centre - radius, `d ${distance}, seed ${JSON.stringify(seed)}: some of it hides behind the world`).toBeLessThan(rim)
                expect(centre + radius, `d ${distance}, seed ${JSON.stringify(seed)}: some of it shows past the rim`).toBeGreaterThan(rim)
            }
        }
    })

    it('goes all the way round the world with turn, and further out with depth', () => {
        const at = (seed: StoneSeed) => stonePlacement('location', seed).position
        expect(at({ turn: 0, depth: 0, height: 0.5 })[0]).toBeCloseTo(R * STONE_LOCATION.rimNearest, 9)
        expect(at({ turn: 0.25, depth: 0, height: 0.5 })[1]).toBeCloseTo(R * STONE_LOCATION.rimNearest, 9)
        expect(at({ turn: 0.5, depth: 1, height: 0.5 })[0]).toBeCloseTo(-R * STONE_LOCATION.rimFarthest, 9)
        // The world stays still while it is dragged (only it turns), so the stone needs no other axis.
        expect(at({ turn: 0.3, depth: 0.4, height: 0 })).toEqual(at({ turn: 0.3, depth: 0.4, height: 1 }))
    })
})

describe('stonePlacement: Aarde', () => {
    it('floats outside the globe and its halo, inside the camera start distance', () => {
        for (const seed of seedGrid()) {
            const { position, size } = stonePlacement('earth', seed)
            const distance = Math.hypot(...position)
            expect(distance).toBeGreaterThanOrEqual(STONE_EARTH.nearest - 1e-6)
            expect(distance).toBeLessThanOrEqual(STONE_EARTH.farthest + 1e-6)
            expect(distance - size / 2).toBeGreaterThan(STONE_EARTH.haloRadius)
            expect(distance + size).toBeLessThan(STONE_EARTH.cameraDistance)
            expect(size).toBe(STONE_EARTH.size)
        }
    })

    it('is always reachable: turned to its side, the camera sees it between itself and the globe', () => {
        for (const seed of seedGrid()) {
            const { position } = stonePlacement('earth', seed)
            const distance = Math.hypot(...position)
            const yaw = Math.atan2(position[0], position[2])
            const elevation = Math.asin(position[1] / distance)
            // Never higher or lower than the camera's pitch limit.
            expect(Math.abs(elevation)).toBeLessThanOrEqual(STONE_EARTH.tilt + 1e-9)
            expect(STONE_EARTH.tilt).toBeLessThan(STONE_EARTH.cameraPitch)
            // The camera at that yaw and pitch, at its start distance (EarthGlobeScene.vue orbit).
            const d = STONE_EARTH.cameraDistance
            const camera = [Math.sin(yaw) * Math.cos(elevation) * d, Math.sin(elevation) * d, Math.cos(yaw) * Math.cos(elevation) * d]
            expect(blockedBySphere(xyz(camera), xyz(position), STONE_EARTH.globeRadius)).toBe(false)
            // In front of the camera, on its line of sight to the globe centre.
            const toStone = position.map((v, i) => v - camera[i]!)
            const toCentre = camera.map(v => -v)
            const cos = toStone.reduce((sum, v, i) => sum + v * toCentre[i]!, 0) / (Math.hypot(...toStone) * Math.hypot(...toCentre))
            expect(cos).toBeGreaterThan(0.999)
            expect(Math.hypot(...toStone)).toBeGreaterThan(1)
        }
    })

    it('hides behind the globe from the other side', () => {
        const { position } = stonePlacement('earth', { turn: 0, depth: 0.5, height: 0.5 })
        expect(blockedBySphere({ x: 0, y: 0, z: -14 }, xyz(position), STONE_EARTH.globeRadius)).toBe(true)
        expect(blockedBySphere({ x: 0, y: 0, z: 14 }, xyz(position), STONE_EARTH.globeRadius)).toBe(false)
        // Beside the globe, seen past its edge: not blocked.
        expect(blockedBySphere({ x: 0, y: 0, z: -14 }, { x: 8, y: 0, z: 0 }, STONE_EARTH.globeRadius)).toBe(false)
    })
})

describe('seeds', () => {
    it('clamps values outside 0..1 (and non-numbers to 0)', () => {
        expect(clampStoneSeed({ turn: -1, depth: 2, height: Number.NaN })).toEqual({ turn: 0, depth: 1, height: 0 })
        for (const scene of ['universe', 'location', 'earth'] as const) {
            expect(stonePlacement(scene, { turn: -3, depth: 9, height: -0.5 }, 20)).toEqual(stonePlacement(scene, { turn: 0, depth: 1, height: 0 }, 20))
        }
    })

    it('different seeds hide a stone in different places', () => {
        const random = seededRandom(42)
        for (const scene of ['universe', 'location', 'earth'] as const) {
            const places = Array.from({ length: 20 }, () => stonePlacement(scene, rollStoneSeed(random), 25).position)
            const keys = new Set(places.map(p => p.map(v => v.toFixed(3)).join(',')))
            expect(keys.size).toBe(places.length)
        }
    })

    it('rolls three values from the random source', () => {
        const values = [0.1, 0.2, 0.3]
        expect(rollStoneSeed(() => values.shift()!)).toEqual({ turn: 0.1, depth: 0.2, height: 0.3 })
    })

    it('parses the ?stones= test hook: three numbers, clamped', () => {
        expect(parseStoneSeed('0.5,0,0.75')).toEqual({ turn: 0.5, depth: 0, height: 0.75 })
        expect(parseStoneSeed(' 0.25 , 1 , 0 ')).toEqual({ turn: 0.25, depth: 1, height: 0 })
        expect(parseStoneSeed('2,-1,0.5')).toEqual({ turn: 1, depth: 0, height: 0.5 })
        expect(parseStoneSeed('0.5,0')).toBeNull()
        expect(parseStoneSeed('0.5,,0')).toBeNull()
        expect(parseStoneSeed('a,b,c')).toBeNull()
        expect(parseStoneSeed('')).toBeNull()
    })
})

describe('stoneLook and stoneIdle', () => {
    it('hidden at 0, revealed at 1, clamped outside', () => {
        expect(stoneLook(0)).toEqual(STONE_HIDDEN)
        expect(stoneLook(1)).toEqual(STONE_REVEALED)
        expect(stoneLook(-1)).toEqual(STONE_HIDDEN)
        expect(stoneLook(4)).toEqual(STONE_REVEALED)
    })

    it('hidden is faint, revealed clearly brighter, steadily in between', () => {
        expect(STONE_HIDDEN.emissive).toBeLessThan(0.5)
        expect(STONE_REVEALED.emissive).toBeGreaterThan(STONE_HIDDEN.emissive * 3)
        expect(STONE_REVEALED.glint).toBeGreaterThan(STONE_HIDDEN.glint)
        const half = stoneLook(0.5)
        expect(half.emissive).toBeCloseTo((STONE_HIDDEN.emissive + STONE_REVEALED.emissive) / 2, 6)
        expect(half.glint).toBeCloseTo((STONE_HIDDEN.glint + STONE_REVEALED.glint) / 2, 6)
    })

    it('spins slowly, bobs a little and twinkles within bounds; frozen time is a still stone', () => {
        expect(stoneIdle(0)).toEqual({ spin: 0, bob: 0, twinkle: 0.75 })
        for (let t = 0; t < 30; t += 0.41) {
            const { bob, twinkle } = stoneIdle(t)
            expect(Math.abs(bob)).toBeLessThanOrEqual(0.12)
            expect(twinkle).toBeGreaterThanOrEqual(0.5)
            expect(twinkle).toBeLessThanOrEqual(1)
        }
        expect(stoneIdle(1).spin).toBeLessThan(1)
        expect(stoneIdle(5.5)).toEqual(stoneIdle(5.5))
    })
})

describe('normaliseStone', () => {
    it('centres the box and makes its largest dimension 1', () => {
        // The Mind Stone's mesh box in the file.
        const box = { min: [-66.49, -62.98, -10.27], max: [64.38, 64.61, 43.94] } as const
        const { scale, offset } = normaliseStone(box)
        const min = box.min.map((v, i) => v * scale + offset[i]!)
        const max = box.max.map((v, i) => v * scale + offset[i]!)
        expect(Math.max(...max.map((v, i) => v - min[i]!))).toBeCloseTo(1, 6)
        for (let i = 0; i < 3; i++) expect((min[i]! + max[i]!) / 2).toBeCloseTo(0, 6)
    })

    it('leaves an empty box at scale 1', () => {
        expect(normaliseStone({ min: [1, 1, 1], max: [1, 1, 1] }).scale).toBe(1)
    })
})

describe('glintTint', () => {
    it('is the item colour mixed halfway to white', () => {
        expect(glintTint('#000000')).toBe('rgb(128, 128, 128)')
        expect(glintTint('#FFFFFF')).toBe('rgb(255, 255, 255)')
        expect(glintTint('#3278ff')).toBe('rgb(153, 188, 255)')
        // Every built-in stone keeps its own hue, lighter.
        const tints = DEFAULT_COLLECTIBLES.map(item => glintTint(item.colour))
        expect(new Set(tints).size).toBe(DEFAULT_COLLECTIBLES.length)
    })

    it('gives white for anything that is not a #RRGGBB colour', () => {
        for (const colour of ['', 'red', '#fff', 'rgb(1, 2, 3)', '#12345g']) expect(glintTint(colour)).toBe('rgb(255, 255, 255)')
    })
})

describe('the model file', () => {
    // The built-in stones all come from one file, each from a node of its own.
    const STONE_MODEL_URL = DEFAULT_COLLECTIBLES[0]!.model.url
    const file = resolve(import.meta.dirname, '../../public', `.${STONE_MODEL_URL}`)
    const glb = readFileSync(file)
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as {
        asset: { version: string, extras?: { author?: string, license?: string, source?: string } }
        extensionsRequired?: string[]
        nodes: Array<{ name?: string, children?: number[], mesh?: number }>
    }

    it('is the unmodified GLB download', () => {
        expect(glb.subarray(0, 4).toString('ascii')).toBe('glTF')
        expect(glb.readUInt32LE(4)).toBe(2)
        expect(statSync(file).size).toBe(106032)
        expect(json.extensionsRequired ?? []).toEqual([])
    })

    it('keeps its credits (CC BY 4.0)', () => {
        expect(json.asset.extras?.author).toBe('Anthony Yanez (https://sketchfab.com/paulyanez)')
        expect(json.asset.extras?.license).toMatch(/CC-BY-4\.0/)
        expect(json.asset.extras?.source).toBe('https://sketchfab.com/3d-models/infinity-stones-avengers-e195055fa4a24e07bacfc16089858695')
    })

    it('every built-in collectible names this file and a node of its own', () => {
        expect(DEFAULT_COLLECTIBLES.every(item => item.model.url === STONE_MODEL_URL)).toBe(true)
        expect(new Set(DEFAULT_COLLECTIBLES.map(item => item.model.node)).size).toBe(DEFAULT_COLLECTIBLES.length)
    })

    it('has a named node with a mesh under it for every stone', () => {
        for (const name of DEFAULT_COLLECTIBLES.map(item => item.model.node)) {
            const node = json.nodes.find(n => n.name === name)
            expect(node, name).toBeDefined()
            const meshUnder = (index: number): boolean => {
                const n = json.nodes[index]!
                return n.mesh !== undefined || (n.children ?? []).some(meshUnder)
            }
            expect((node!.children ?? []).some(meshUnder), name).toBe(true)
        }
    })

    it('loads in three: every stone is found, centred, 1 unit large and upright', async () => {
        const buffer = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength)
        const gltf = await new GLTFLoader().parseAsync(buffer, '')
        for (const { code, model, colour } of DEFAULT_COLLECTIBLES) {
            const source = modelSource(THREE, gltf.scene, model.node)
            expect(source, code).not.toBeNull()
            const stone = buildStone(THREE, code, source!, colour)
            const object = stone.object as unknown as THREE.Object3D
            object.updateMatrixWorld(true)
            const box = new THREE.Box3().setFromObject(object, true)
            const size = box.getSize(new THREE.Vector3())
            const centre = box.getCenter(new THREE.Vector3())
            expect(Math.max(size.x, size.y, size.z), code).toBeCloseTo(1, 5)
            expect(centre.length(), code).toBeLessThan(1e-5)
            // Upright: the stones face the viewer, so their depth (z) is their thinnest side.
            expect(size.z, code).toBeLessThan(Math.min(size.x, size.y))
            // Its own material copy, the geometry shared with the file.
            expect(stone.material).toBeInstanceOf(THREE.MeshStandardMaterial)
            expect(stone.material).not.toBe(source!.material)
            expect(stone.material.emissive.getHex()).not.toBe(0)
        }
        // Two stones never share a mesh, and a node the file lacks gives null.
        const geometries = DEFAULT_COLLECTIBLES.map(item => modelSource(THREE, gltf.scene, item.model.node)!.geometry)
        expect(new Set(geometries).size).toBe(DEFAULT_COLLECTIBLES.length)
        expect(modelSource(THREE, gltf.scene, 'Ego Stone')).toBeNull()
    })

    it('an item whose material is not a standard one gets a plain material in its own colour', async () => {
        const buffer = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength)
        const gltf = await new GLTFLoader().parseAsync(buffer, '')
        const source = modelSource(THREE, gltf.scene, DEFAULT_COLLECTIBLES[0]!.model.node)!
        const stone = buildStone(THREE, 'caps_shield', { ...source, material: new THREE.MeshBasicMaterial() }, '#3278FF')
        expect(stone.material).toBeInstanceOf(THREE.MeshStandardMaterial)
        expect(stone.material.emissive.getHexString()).toBe('3278ff')
        expect((stone.object as unknown as THREE.Object3D).name).toBe('collectible-caps_shield')
    })
})
