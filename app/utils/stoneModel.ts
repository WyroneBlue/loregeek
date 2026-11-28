/**
 * The collectibles as 3D models (the Infinity Stones for the MCU), hidden in
 * the 3D scenes (HiddenStone.vue) and on ordinary pages
 * (CollectibleSpotScene.vue). Every collectible names its model file and the
 * node in it (shared/schemas/collectible.ts). The stones come from
 * public/models/stones/infinity-stones.glb, "Infinity Stones (Avengers)" by
 * Anthony Yanez (@paulyanez) on Sketchfab, CC BY 4.0, credited in Settings >
 * Over and public/models/stones/CREDITS.txt. The file is used unmodified.
 *
 * That file holds all six stones side by side, hundreds of units apart, each
 * about 130 units wide, under two parent nodes of the Sketchfab FBX export
 * that rotate the whole file (they cancel out). An item is taken out on its
 * own: its rotation from the file is baked in (so "up" in the file is up in
 * the scene), it is centred on its bounding box and scaled so its largest
 * dimension is 1 unit (normaliseStone). The scene gives it its size.
 *
 * Where an item hides in a scene is decided once per page visit by a seed
 * (rollStoneSeed, stonePlacement): always outside the layout of cards on the
 * 3D timeline, peeking out from behind the rim of the world on a location
 * screen, or around the globe on an Earth location screen, and always
 * somewhere the page's own camera controls can bring into view. How much it shows comes from
 * stoneLook; the reveal easing is the Watcher's (stepReveal).
 *
 * Loading is lazy: three's GLTFLoader is imported only when an item is
 * actually shown, and every parsed file is cached by its url, so the other
 * items of that file and later visits only build a new mesh around the
 * shared geometry.
 */
import type { BufferGeometry, Material, MeshStandardMaterial, Object3D } from 'three'
import type { CollectibleModel } from '#shared/schemas/collectible'
import type { BoxLike } from './watcherModel'

/**
 * The colour of the soft glint around an item: its own colour (`#RRGGBB`)
 * mixed halfway to white, so the glint reads as light and not as paint.
 * Anything that is not a `#RRGGBB` colour gives white.
 */
export function glintTint(colour: string): string {
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour)
    if (!match) return 'rgb(255, 255, 255)'
    const [r, g, b] = match.slice(1).map(part => Math.round((Number.parseInt(part, 16) + 255) / 2)) as [number, number, number]
    return `rgb(${r}, ${g}, ${b})`
}

/** The 3D scenes a stone can hide in: the 3D timeline, a world and the Earth globe on a location screen. */
export type StoneScene = 'universe' | 'location' | 'earth'

/** Where a stone hides, each value 0..1 (values outside are clamped). */
export interface StoneSeed {
    /** Direction around the scene centre: 0..1 is a full circle. */
    turn: number
    /** 0 = as near as it comes, 1 = as far away as it goes. */
    depth: number
    /** 0 = lowest, 1 = highest. */
    height: number
}

/** A hidden collectible as the page hands it to its canvas. */
export interface SceneStone {
    code: string
    model: CollectibleModel
    /** Its light colour (`#RRGGBB`): the scenes are unlit. */
    colour: string
    seed: StoneSeed
    /** Pointer or keyboard focus is on it (canvas or its button). */
    revealed: boolean
}

export interface StonePlacement {
    position: [number, number, number]
    /** Largest dimension of the stone in scene units. */
    size: number
}

/**
 * The 3D timeline: a stone stands outside the whole layout (`layoutRadius`,
 * the reach of the cards from the scene centre), never between the cards, at
 * least `clearance` beyond the rim.
 */
export const STONE_SPACE = Object.freeze({
    clearance: 10,
    /** How much further away the farthest stone stands. */
    depth: 35,
    /** Height range in the scene. */
    lowest: -6,
    heightRange: 18,
    size: 1.6,
})

/**
 * A world on a location screen (LocationWorldScene.vue): the camera stays on
 * the axis in front of the world and only zooms in and out (dragging turns
 * the world, not the camera), between about 5 and 35 units away. So a stone
 * peeks out from behind the world's rim: `rimNearest` to `rimFarthest` world
 * radii from the view axis, `behind` the world's centre plane. At every one of
 * those distances part of it hides behind the world and part of it shows past
 * the rim, and it never pokes into the world itself (its centre is at least
 * radius + size / 2 from the world centre). The atmosphere shell is
 * see-through and never hides it.
 */
export const STONE_LOCATION = Object.freeze({
    /** RADIUS in LocationWorldScene.vue. */
    worldRadius: 2,
    rimNearest: 1.09,
    rimFarthest: 1.14,
    behind: 0.6,
    size: 0.5,
})

/**
 * An Earth location screen: the camera orbits the globe (EarthGlobeScene.vue: any direction
 * around it, a pitch of at most ±`cameraPitch`, distance 8 to 30, 14 at the
 * start and after a reset), so a stone floats anywhere around the globe,
 * between `nearest` and `farthest` from its centre: outside the globe and its
 * halo (radius 5 × 1.14), inside the camera's start distance, and never
 * higher or lower than `tilt` (below the camera's pitch limit). Turning the
 * globe (which turns the camera around it) to the stone's side always puts
 * it right between the camera and the globe, in view.
 */
export const STONE_EARTH = Object.freeze({
    /** GLOBE_RADIUS in EarthGlobeScene.vue; the globe hides a stone behind it. */
    globeRadius: 5,
    haloRadius: 5 * 1.14,
    nearest: 7,
    farthest: 10,
    /** Highest elevation above (or below) the equator, in radians. */
    tilt: 0.6,
    /** The camera's pitch limit and start distance (EarthGlobeScene.vue). */
    cameraPitch: 0.8,
    cameraDistance: 14,
    size: 0.45,
})

/** Radius of the forgiving click/tap sphere around a stone, as a multiple of its size. */
export const STONE_HIT_RADIUS = 2.2

function unit(value: number): number {
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}

/** A seed with every value clamped to 0..1 (non-numbers become 0). */
export function clampStoneSeed(seed: StoneSeed): StoneSeed {
    return { turn: unit(seed.turn), depth: unit(seed.depth), height: unit(seed.height) }
}

/** A new hiding place; `random` returns values in [0, 1) (tests pass a seeded one). */
export function rollStoneSeed(random: () => number): StoneSeed {
    return { turn: random(), depth: random(), height: random() }
}

/**
 * The seed of the dev/E2E test hook `?stones=turn,depth,height` (three
 * numbers 0..1, clamped); null when it is not three numbers.
 */
export function parseStoneSeed(value: string): StoneSeed | null {
    const parts = value.split(',').map(part => part.trim())
    if (parts.length !== 3 || parts.some(part => part === '')) return null
    const [turn, depth, height] = parts.map(Number) as [number, number, number]
    if (![turn, depth, height].every(Number.isFinite)) return null
    return clampStoneSeed({ turn, depth, height })
}

/**
 * Where a stone hides in a scene. Directions follow the scenes' camera orbit:
 * `turn` t points the same way as a camera yaw of t × 2π (x = sin, z = cos).
 *
 * - universe: `layoutRadius` + clearance + depth × 35 from the scene centre,
 *   between 6 below and 12 above it, 1.6 units large.
 * - location: around the world's rim in the plane facing the camera (`turn`
 *   0 is to the right, 0.25 straight up), further out with `depth`, 0.6
 *   behind the world's centre, 0.5 units large; `height` is not used, as the
 *   camera never leaves the view axis.
 * - earth: 7 to 10 units from the globe centre at an elevation of at most
 *   ±0.6 rad, 0.45 units large (see STONE_EARTH for why it is always reachable).
 */
export function stonePlacement(scene: StoneScene, seed: StoneSeed, layoutRadius = 0): StonePlacement {
    const { turn, depth, height } = clampStoneSeed(seed)
    const yaw = turn * Math.PI * 2
    if (scene === 'location') {
        const { worldRadius, rimNearest, rimFarthest, behind, size } = STONE_LOCATION
        const fromAxis = worldRadius * (rimNearest + (rimFarthest - rimNearest) * depth)
        return { position: [Math.cos(yaw) * fromAxis, Math.sin(yaw) * fromAxis, -behind], size }
    }
    if (scene === 'earth') {
        const { nearest, farthest, tilt, size } = STONE_EARTH
        const distance = nearest + (farthest - nearest) * depth
        const elevation = (height * 2 - 1) * tilt
        const flat = Math.cos(elevation) * distance
        return {
            position: [Math.sin(yaw) * flat, Math.sin(elevation) * distance, Math.cos(yaw) * flat],
            size,
        }
    }
    const { clearance, lowest, heightRange, size } = STONE_SPACE
    const distance = Math.max(0, layoutRadius) + clearance + STONE_SPACE.depth * depth
    return {
        position: [Math.sin(yaw) * distance, lowest + heightRange * height, Math.cos(yaw) * distance],
        size,
    }
}

interface XYZ { x: number, y: number, z: number }

/**
 * Whether a sphere of `radius` around the scene centre lies on the straight
 * line from `from` to `to` (the globe in front of a stone, seen from the camera).
 */
export function blockedBySphere(from: XYZ, to: XYZ, radius: number): boolean {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const dz = to.z - from.z
    const a = dx * dx + dy * dy + dz * dz
    if (a === 0 || radius <= 0) return false
    const b = 2 * (from.x * dx + from.y * dy + from.z * dz)
    const c = from.x * from.x + from.y * from.y + from.z * from.z - radius * radius
    const disc = b * b - 4 * a * c
    if (disc < 0) return false
    const root = Math.sqrt(disc)
    const near = (-b - root) / (2 * a)
    const far = (-b + root) / (2 * a)
    return (near > 0 && near < 1) || (far > 0 && far < 1)
}

/**
 * How much a stone shows. Hidden it is a small, faint gem you have to look
 * for; with the pointer (or keyboard focus) on it, it lights up clearly.
 */
export interface StoneLook {
    /** Emissive intensity of its material (the scenes are unlit: this is all its light). */
    emissive: number
    /** Opacity of the soft glint around it. */
    glint: number
}

export const STONE_HIDDEN: Readonly<StoneLook> = { emissive: 0.35, glint: 0.18 }
export const STONE_REVEALED: Readonly<StoneLook> = { emissive: 1.25, glint: 0.85 }

/** The look for a reveal amount in [0, 1] (0 = hidden, 1 = revealed); clamped outside. */
export function stoneLook(reveal: number): StoneLook {
    const t = unit(reveal)
    // Weighted this way the ends are exact (0 gives the hidden, 1 the revealed values).
    const mix = (from: number, to: number) => from * (1 - t) + to * t
    return {
        emissive: mix(STONE_HIDDEN.emissive, STONE_REVEALED.emissive),
        glint: mix(STONE_HIDDEN.glint, STONE_REVEALED.glint),
    }
}

/**
 * Idle movement at `elapsed` seconds: a slow spin (radians), a small bob (a
 * fraction of the stone's size) and the glint's slow twinkle (a factor on
 * its opacity). The caller stops `elapsed` under reduced motion, which
 * freezes all three.
 */
export function stoneIdle(elapsed: number): { spin: number, bob: number, twinkle: number } {
    return {
        spin: elapsed * 0.6,
        bob: Math.sin(elapsed * 0.25 * Math.PI * 2) * 0.12,
        twinkle: 0.75 + Math.sin(elapsed * 0.3 * Math.PI * 2) * 0.25,
    }
}

export interface StoneTransform {
    /** Uniform scale that makes the largest dimension 1 unit. */
    scale: number
    /** Position (after scaling) that puts the bounding box centre on the origin. */
    offset: [number, number, number]
}

/** Scale and offset that centre a stone with bounding box `box` and make it 1 unit large. */
export function normaliseStone(box: BoxLike): StoneTransform {
    const largest = Math.max(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2])
    const scale = largest > 0 ? 1 / largest : 1
    return {
        scale,
        offset: [0, 1, 2].map(axis => -((box.min[axis]! + box.max[axis]!) / 2) * scale) as [number, number, number],
    }
}

export interface LoadedStone {
    /** The stone, 1 unit large and centred on its own origin. */
    object: Object3D
    /** Its own copy of the material (dispose it with the instance); the geometry is shared, never dispose it. */
    material: MeshStandardMaterial
}

type Three = typeof import('three')

export interface StoneSource {
    geometry: BufferGeometry
    material: Material
    /** The mesh's rotation and scale in the file (its world matrix without the translation). */
    quaternion: [number, number, number, number]
    scale: [number, number, number]
}

interface ParsedModel {
    three: Three
    scene: unknown
    /** The sources found so far, by node name (null: the file has no such node). */
    sources: Map<string, StoneSource | null>
}

/** One parsed file per url; a failed load is forgotten, so the next visit tries again. */
const parsed = new Map<string, Promise<ParsedModel>>()

// Typed by what is used: @pmndrs/pointer-events (Tres 5) augments the
// Object3D interface of 'three', which the nodes handed to traverse() and
// the loader's scene do not pick up (see utils/watcherModel.ts).
type Node = Pick<Object3D, 'name' | 'traverse' | 'matrixWorld'> & { isMesh?: boolean, geometry?: BufferGeometry, material?: Material | Material[] }
type SceneRoot = Node & { updateMatrixWorld: (force?: boolean) => void, getObjectByName: (name: string) => Node | undefined }

/**
 * The first mesh under the node called `node` in a loaded file (`scene`: the
 * GLTFLoader result's scene; GLTFLoader turns the spaces of a node name into
 * underscores). Null when the file has no such node or no mesh under it.
 */
export function modelSource(three: Three, scene: unknown, node: string): StoneSource | null {
    const root = scene as SceneRoot
    root.updateMatrixWorld(true)
    const holder = root.getObjectByName(three.PropertyBinding.sanitizeNodeName(node))
    let mesh: Node | null = null
    holder?.traverse((child: Node) => {
        if (!mesh && child.isMesh) mesh = child
    })
    const found = mesh as Node | null
    if (!found?.geometry || !found.material || Array.isArray(found.material)) return null
    const position = new three.Vector3()
    const quaternion = new three.Quaternion()
    const scale = new three.Vector3()
    found.matrixWorld.decompose(position, quaternion, scale)
    return {
        geometry: found.geometry,
        material: found.material,
        quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w],
        scale: [scale.x, scale.y, scale.z],
    }
}

async function parseModel(url: string): Promise<ParsedModel> {
    const [{ GLTFLoader }, three] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three'),
    ])
    const gltf = await new GLTFLoader().loadAsync(url)
    return { three, scene: gltf.scene, sources: new Map() }
}

/**
 * A new item around a shared source: its own material copy (a plain one in
 * `colour` when the file's material is not a standard one), the file's
 * rotation baked in, centred and 1 unit large (normaliseStone).
 */
export function buildStone(three: Three, code: string, source: StoneSource, colour: string): LoadedStone {
    const material = source.material instanceof three.MeshStandardMaterial
        ? source.material.clone()
        : new three.MeshStandardMaterial({ color: colour, emissive: colour })
    const mesh = new three.Mesh(source.geometry, material)
    mesh.quaternion.set(...source.quaternion)
    mesh.scale.set(...source.scale)
    mesh.updateMatrixWorld(true)
    const box = new three.Box3().setFromObject(mesh, true)
    const { scale, offset } = normaliseStone({ min: box.min.toArray(), max: box.max.toArray() })
    mesh.scale.multiplyScalar(scale)
    mesh.position.set(...offset)
    const group = new three.Group()
    group.name = `collectible-${code}`
    group.add(mesh)
    return { object: group as unknown as Object3D, material }
}

/**
 * One item's model, normalised (a fresh object per call); rejects when the
 * file cannot load or lacks the node.
 */
export async function loadCollectibleModel(code: string, model: CollectibleModel, colour: string): Promise<LoadedStone> {
    let pending = parsed.get(model.url)
    if (!pending) {
        pending = parseModel(model.url)
        parsed.set(model.url, pending)
        const started = pending
        started.catch(() => {
            if (parsed.get(model.url) === started) parsed.delete(model.url)
        })
    }
    const file = await pending
    let source = file.sources.get(model.node)
    if (source === undefined) {
        source = modelSource(file.three, file.scene, model.node)
        file.sources.set(model.node, source)
    }
    if (!source) throw new Error(`node "${model.node}" is not in ${model.url}`)
    return buildStone(file.three, code, source, colour)
}

/**
 * Faces turned to the camera shine fully, faces seen edge-on less: the cut of
 * a gem shows without any light in the scene.
 */
export function shadeByFacing(material: MeshStandardMaterial): void {
    material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance *= mix(0.45, 1.0, abs(dot(normalize(normal), normalize(vViewPosition))));`)
    }
    material.needsUpdate = true
}
