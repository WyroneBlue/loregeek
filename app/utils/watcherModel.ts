/**
 * The Watcher's 3D model (watcherStyle "3d"): public/models/watcher/watcher.glb,
 * "Watcher(Textured)(Rigged)" by 3D MODELS (@3dworldz) on Sketchfab, CC BY 4.0,
 * credited in Settings > Over and public/models/watcher/CREDITS.txt.
 * Optimised with gltf-transform (WebP textures, quantised meshes; no meshopt,
 * which would need WebAssembly and 'wasm-unsafe-eval' in the CSP).
 *
 * The file is off-centre and does not stand on y = 0, so it is normalised to
 * the size the spawn spots were made for: a figure WATCHER_MODEL_HEIGHT units
 * tall at scale 1, centred on x/z and standing on y = 0. Only the bust shows
 * (WATCHER_BUST below); TheWatcher puts his hit sphere at its middle.
 *
 * Loading is lazy: three's GLTFLoader and SkeletonUtils are imported only
 * when the 3D Watcher actually spawns, and the parsed file is cached, so a
 * later spawn only clones it.
 */
import type { Object3D } from 'three'

export const WATCHER_MODEL_URL = '/models/watcher/watcher.glb'

/** Height of the normalised figure at scale 1 (the old procedural model was 4 units too). */
export const WATCHER_MODEL_HEIGHT = 4

export interface BoxLike {
    min: readonly [number, number, number]
    max: readonly [number, number, number]
}

export interface ModelTransform {
    /** Uniform scale that makes the model WATCHER_MODEL_HEIGHT tall. */
    scale: number
    /** Position (after scaling) that centres x/z on 0 and puts the lowest point on y = 0. */
    offset: [number, number, number]
}

/** Scale and offset that normalise a model with bounding box `box`. */
export function normaliseModel(box: BoxLike, height = WATCHER_MODEL_HEIGHT): ModelTransform {
    const size = box.max[1] - box.min[1]
    const scale = size > 0 ? height / size : 1
    const centreX = (box.min[0] + box.max[0]) / 2
    const centreZ = (box.min[2] + box.max[2]) / 2
    return {
        scale,
        offset: [-centreX * scale, -box.min[1] * scale, -centreZ * scale],
    }
}

/** Calm idle: a slow breath (scale) and a small bob, both stop under "Minder beweging". */
export function watcherIdle(elapsed: number, animate: boolean): { breath: number, bob: number } {
    if (!animate) return { breath: 1, bob: 0 }
    return {
        breath: 1 + Math.sin(elapsed * 0.2 * Math.PI * 2) * 0.012,
        bob: Math.sin(elapsed * 0.13 * Math.PI * 2) * 0.03,
    }
}

/** Smallest target for the Watcher's keyboard button; with less room in the free zone it hides. */
export const WATCHER_BUTTON_MIN = 44

/**
 * The 3D Watcher is a bust: head, collar and shoulders of the model, large
 * and deep in the background; below the chest he dissolves into the haze
 * (design: "De Watcher · buste in de scène"). Heights are in the normalised
 * model's own units (0 = feet, WATCHER_MODEL_HEIGHT = top of the head).
 */
export const WATCHER_BUST = Object.freeze({
    /** Above this height he is fully there; at `fadeTo` he has dissolved. */
    fadeFrom: 2.85,
    fadeTo: 1.9,
    /** Middle of what shows: the hit sphere and his button sit here. */
    centre: 3.2,
    /** Radius of the hit sphere at scale 1. */
    radius: 1.0,
    /** His size in the scene. It is fixed: the further away he stands, the smaller he looks. */
    scale: 36,
    /** Designed distance from the scene centre (forced spawns), and at least this far behind the rim of the layout. */
    distance: 150,
    clearance: 90,
    /**
     * An unforced spawn picks a depth between these distances from the scene
     * centre; nearest never closer than `nearClearance` behind the rim of the
     * layout, so he is never near a card. The camera looks down on the scene,
     * so the further away he stands, the higher he shows on screen by himself:
     * near he is large and low behind the cards, far away small and high in
     * the open sky. The farthest stands `sink` lower in the scene, which keeps
     * him below the top of the screen.
     */
    nearDistance: 110,
    nearClearance: 60,
    farDistance: 330,
    sink: 10,
    /**
     * The middle of the bust lies this far below the spot's height: the camera
     * looks down on the scene, so something that far away would otherwise
     * stand against the top of the screen. Not further down either: his head
     * stays in the open sky above the cards, which only pass his chest.
     */
    drop: 25,
    /** How far the head turns after the pointer, in radians (yaw, pitch). */
    headYaw: 12 * Math.PI / 180,
    headPitch: 8 * Math.PI / 180,
})

export interface WatcherPlacement {
    position: [number, number, number]
    scale: number
}

/**
 * Where the bust stands for a spawn spot (utils/watcherSpawn.ts): in the
 * spot's direction from the scene centre, always WATCHER_BUST.scale large.
 * His size never changes with the distance, so far away he really is smaller.
 *
 * With a `depth` (0..1, an unforced spawn) he stands anywhere between near
 * (depth 0: `nearDistance`, or `nearClearance` behind the rim of a wider
 * layout), where he is large and low on screen, and far away (depth 1:
 * `farDistance`), where he is small and high on screen.
 *
 * Without a depth (forced spawns: tests, the dev hook) he stands at the
 * designed place: WATCHER_BUST.distance away, or `clearance` behind the rim of
 * a wider layout, and then lower in proportion so the camera sees him at the
 * same angle. In both cases the middle of the bust starts WATCHER_BUST.drop
 * below the spot's height.
 */
export function watcherBustPlacement(spot: readonly [number, number, number], layoutRadius = 0, depth?: number): WatcherPlacement {
    const flat = Math.hypot(spot[0], spot[2])
    const dirX = flat > 0 ? spot[0] / flat : 0
    const dirZ = flat > 0 ? spot[2] / flat : -1
    const { centre, drop, scale } = WATCHER_BUST
    let distance: number
    let middle: number
    if (depth === undefined) {
        distance = Math.max(WATCHER_BUST.distance, layoutRadius + WATCHER_BUST.clearance)
        middle = spot[1] - drop * (distance / WATCHER_BUST.distance)
    }
    else {
        const t = Math.min(1, Math.max(0, depth))
        const nearest = Math.max(WATCHER_BUST.nearDistance, layoutRadius + WATCHER_BUST.nearClearance)
        const farthest = Math.max(nearest, WATCHER_BUST.farDistance)
        distance = nearest + (farthest - nearest) * t
        middle = spot[1] - drop - WATCHER_BUST.sink * t
    }
    return {
        position: [dirX * distance, middle - centre * scale, dirZ * distance],
        scale,
    }
}

/**
 * How much of the 3D Watcher shows. He hides: a dark shape in the haze with
 * a thin rim of light and two small eye lights. With the pointer (or keyboard
 * focus) on him he comes out of the dark, but stays a shade: never full colour.
 */
export interface WatcherLook {
    /** Intensity of his own fill and key light (TheWatcher3D). */
    fill: number
    key: number
    /** Strength of the rim of light along his outline. */
    rim: number
    /** How much of the model's own colour shows (0 = a cool grey shade). */
    colour: number
    /** Opacity of the eye lights. */
    eyes: number
    /** Opacity factor of the haze around him. */
    haze: number
}

export const WATCHER_HIDDEN: Readonly<WatcherLook> = { fill: 0.012, key: 0, rim: 0.18, colour: 0, eyes: 0.2, haze: 1 }
export const WATCHER_REVEALED: Readonly<WatcherLook> = { fill: 0.12, key: 0.3, rim: 1.3, colour: 0.2, eyes: 1, haze: 0.4 }

/** The look for a reveal amount in [0, 1] (0 = hidden, 1 = fully out of the dark). */
export function watcherLook(reveal: number): WatcherLook {
    const t = Math.min(1, Math.max(0, reveal))
    const mix = (from: number, to: number) => from + (to - from) * t
    return {
        fill: mix(WATCHER_HIDDEN.fill, WATCHER_REVEALED.fill),
        key: mix(WATCHER_HIDDEN.key, WATCHER_REVEALED.key),
        rim: mix(WATCHER_HIDDEN.rim, WATCHER_REVEALED.rim),
        colour: mix(WATCHER_HIDDEN.colour, WATCHER_REVEALED.colour),
        eyes: mix(WATCHER_HIDDEN.eyes, WATCHER_REVEALED.eyes),
        haze: mix(WATCHER_HIDDEN.haze, WATCHER_REVEALED.haze),
    }
}

/** The reveal amount `delta` seconds later: he comes out quickly and sinks back slowly. */
export function stepReveal(current: number, revealed: boolean, delta: number): number {
    const target = revealed ? 1 : 0
    const rate = revealed ? 7 : 1.6
    const next = current + (target - current) * (1 - Math.exp(-Math.max(0, delta) * rate))
    return Math.abs(target - next) < 0.001 ? target : next
}

// Typed by what callers use: @pmndrs/pointer-events (Tres 5) augments the
// Object3D interface of 'three', which Group's own base type does not pick up.
type ModelRoot = Pick<Object3D, 'name' | 'traverse'>

let cached: Promise<Object3D> | null = null

type Three = typeof import('three')

/**
 * The rig has no animations and its bind pose is a T-pose. Lower both arms
 * (upper-arm bones, rotated in world space so the rig's own bone axes do not
 * matter) to hang along the body, like a figure that stands and watches.
 */
function relaxArms(three: Three, model: Object3D) {
    const find = (prefix: string) => {
        let found: Object3D | undefined
        model.traverse((node) => {
            if (!found && node.name.startsWith(prefix)) found = node as Object3D
        })
        return found
    }
    const down = new three.Vector3(0, -1, 0)
    for (const side of ['Left', 'Right'] as const) {
        const arm = find(`${side}Arm`)
        const fore = find(`${side}ForeArm`)
        if (!arm?.parent || !fore) continue
        model.updateMatrixWorld(true)
        const from = arm.getWorldPosition(new three.Vector3())
        const dir = fore.getWorldPosition(new three.Vector3()).sub(from).normalize()
        // Mostly down, a little outwards (keeps the hands off the robe).
        const outwards = new three.Vector3(dir.x, 0, dir.z).normalize().multiplyScalar(0.28)
        const target = down.clone().add(outwards).normalize()
        const turn = new three.Quaternion().setFromUnitVectors(dir, target)
        const parentWorld = arm.parent.getWorldQuaternion(new three.Quaternion())
        const armWorld = arm.getWorldQuaternion(new three.Quaternion())
        arm.quaternion.copy(parentWorld.invert().multiply(turn).multiply(armWorld))
    }
    model.updateMatrixWorld(true)
}

async function parseModel(): Promise<Object3D> {
    const [{ GLTFLoader }, three] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three'),
    ])
    const { Box3 } = three
    const gltf = await new GLTFLoader().loadAsync(WATCHER_MODEL_URL)
    const model = gltf.scene
    relaxArms(three, model as unknown as Object3D)
    model.updateMatrixWorld(true)
    const box = new Box3().setFromObject(model, true)
    const { scale, offset } = normaliseModel({ min: box.min.toArray(), max: box.max.toArray() })
    model.scale.multiplyScalar(scale)
    model.position.set(offset[0], offset[1], offset[2])
    model.name = 'watcher-model'
    // Skinned meshes keep their bind-pose bounds; one small figure needs no culling.
    model.traverse((node: ModelRoot & { frustumCulled?: boolean }) => {
        node.frustumCulled = false
    })
    return model as unknown as Object3D
}

/** The normalised model (a fresh clone per call); rejects when the file or WebGL decoding fails. */
export async function loadWatcherModel(): Promise<Object3D> {
    const pending = cached ?? parseModel()
    if (!cached) {
        cached = pending
        pending.catch(() => {
            cached = null
        })
    }
    const source = await pending
    const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js')
    return clone(source)
}
