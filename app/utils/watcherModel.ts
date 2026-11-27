/**
 * The Watcher's 3D model (watcherStyle "3d"): public/models/watcher/watcher.glb,
 * "Watcher(Textured)(Rigged)" by 3D MODELS (@3dworldz) on Sketchfab, CC BY 4.0,
 * credited in Settings > Over and public/models/watcher/CREDITS.txt.
 * Optimised with gltf-transform (WebP textures, quantised meshes; no meshopt,
 * which would need WebAssembly and 'wasm-unsafe-eval' in the CSP).
 *
 * The file is off-centre and does not stand on y = 0, so it is normalised to
 * the size the spawn spots were made for: a figure WATCHER_MODEL_HEIGHT units
 * tall at scale 1, centred on x/z and standing on y = 0 (TheWatcher puts his
 * hit sphere at y + scale * 2, half that height).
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
