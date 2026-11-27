<template>
    <primitive :object="group" />
</template>

<script setup lang="ts">
/**
 * The Watcher as a 3D model (watcherStyle "3d"). He hides, as in the
 * pre-rebuild app: a dark silhouette with a faint rim, two small eye lights
 * and soft haze in the scene's nebula tints around him, so finding him is a
 * little game. With the pointer or keyboard focus on him (`revealed`) his own
 * key, rim and fill light come up and the haze thins (utils/watcherModel.ts:
 * watcherLook, stepReveal). The textured model is
 * loaded from public/models/watcher, lazily on the first spawn and cached
 * (utils/watcherModel.ts: GLTFLoader is fetched only then, normalised to
 * WATCHER_MODEL_HEIGHT with its feet at y = 0). The figure built from
 * primitives below (robe, mantle, high collar, bald head) shows at once as a
 * placeholder and stays if the model cannot be loaded.
 * The figure itself only has standard (lit) materials; the eye lights and the
 * haze are additive, as the scene's own nebulae are.
 * Calm idle: a slow breath and a small bob; under reduced motion he stands
 * still. He always turns to face the camera.
 *
 * Model: "Watcher(Textured)(Rigged)" by 3D MODELS (@3dworldz, Sketchfab),
 * CC BY 4.0, optimised. See public/models/watcher/CREDITS.txt and Settings > Over.
 */
import {
    Group, Mesh, SkinnedMesh, LatheGeometry, SphereGeometry, TorusGeometry, PlaneGeometry, Vector2, Vector3, Object3D,
    MeshStandardMaterial, MeshBasicMaterial, HemisphereLight, DirectionalLight, DoubleSide,
    CanvasTexture, LinearFilter, AdditiveBlending,
} from 'three'
import type { Material } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import type { SceneColors, SceneMotion } from '~/utils/view3d'
import type { WatcherVariant } from '~/types/universe'
import {
    loadWatcherModel, stepReveal, watcherIdle, watcherLook, WATCHER_HIDDEN, WATCHER_MODEL_HEIGHT,
} from '~/utils/watcherModel'

const props = withDefaults(defineProps<{
    position: [number, number, number]
    scale?: number
    motion?: SceneMotion
    /** Pointer or keyboard focus is on him: he comes out of the dark. */
    revealed?: boolean
    /** Scene theme colours; the haze takes the nebula tints. */
    colors?: SceneColors | null
}>(), {
    scale: 8.0,
    motion: () => ({ animateCamera: true, animateBackground: true }),
    revealed: false,
    colors: null,
})

const emit = defineEmits<{
    /** "figure" while the placeholder shows (loading, or the model failed), "model" once it is in. */
    variant: [variant: Extract<WatcherVariant, 'model' | 'figure'>]
}>()

const group = new Group()
group.position.set(...props.position)
const s = props.scale
group.scale.setScalar(s)

// Breath and bob move this inner group; the outer one only turns to the camera.
const body = new Group()
group.add(body)

const placeholder = new Group()
body.add(placeholder)

// Robe: wide hem, narrowing over the body to the shoulders and neck (4 units tall, like the sprite).
const robeGeo = new LatheGeometry([
    new Vector2(0.0, 0.0),
    new Vector2(0.88, 0.02),
    new Vector2(0.82, 0.6),
    new Vector2(0.66, 1.6),
    new Vector2(0.6, 2.35),
    new Vector2(0.56, 2.7),
    new Vector2(0.34, 2.92),
    new Vector2(0.2, 3.02),
    new Vector2(0.0, 3.04),
], 32)
const robeMat = new MeshStandardMaterial({ color: 'rgb(38, 45, 98)', roughness: 0.85, metalness: 0.05 })
const robe = new Mesh(robeGeo, robeMat)
placeholder.add(robe)

// Shoulder mantle: gives the figure its broad, caped silhouette.
const mantleGeo = new SphereGeometry(0.72, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2)
const mantleMat = new MeshStandardMaterial({ color: 'rgb(44, 50, 112)', roughness: 0.8, metalness: 0.05, side: DoubleSide })
const mantle = new Mesh(mantleGeo, mantleMat)
mantle.scale.set(1.15, 0.55, 0.85)
mantle.position.y = 2.62
placeholder.add(mantle)

// High collar behind the head (open at the front).
const collarGeo = new LatheGeometry([
    new Vector2(0.32, 2.8),
    new Vector2(0.42, 3.05),
    new Vector2(0.56, 3.5),
    new Vector2(0.6, 3.62),
], 24, Math.PI * 0.35, Math.PI * 1.3)
const collarMat = new MeshStandardMaterial({ color: 'rgb(44, 50, 112)', roughness: 0.75, metalness: 0.05, side: DoubleSide })
const collar = new Mesh(collarGeo, collarMat)
placeholder.add(collar)

// Sash at the waist (dull gold, not emissive).
const sashGeo = new TorusGeometry(0.665, 0.035, 8, 40)
const sashMat = new MeshStandardMaterial({ color: 'rgb(156, 132, 67)', roughness: 0.55, metalness: 0.35 })
const sash = new Mesh(sashGeo, sashMat)
sash.rotation.x = Math.PI / 2
sash.position.y = 1.62
placeholder.add(sash)

// Head: face plus the large cranium.
const skinMat = new MeshStandardMaterial({ color: 'rgb(217, 211, 197)', roughness: 0.6, metalness: 0 })
const faceGeo = new SphereGeometry(0.34, 24, 18)
const face = new Mesh(faceGeo, skinMat)
face.scale.set(1, 1.12, 0.95)
face.position.set(0, 3.32, 0.04)
placeholder.add(face)
const craniumGeo = new SphereGeometry(0.44, 28, 20)
const cranium = new Mesh(craniumGeo, skinMat)
cranium.scale.set(1, 0.95, 1.05)
cranium.position.set(0, 3.6, -0.06)
placeholder.add(cranium)

// Eyes: pale and plain, no light of their own.
const eyeGeo = new SphereGeometry(0.055, 12, 10)
const eyeMat = new MeshStandardMaterial({ color: 'rgb(238, 241, 247)', roughness: 0.3, metalness: 0 })
for (const side of [-1, 1]) {
    const eye = new Mesh(eyeGeo, eyeMat)
    eye.position.set(side * 0.13, 3.36, 0.34)
    placeholder.add(eye)
}

// Own soft lighting (nothing else in the scenes is lit): a cool hemisphere
// fill, a warm key from the front and a cool rim from behind. Hidden, only a
// little rim is left, so he is a dark shape against the stars; revealed, all
// three come up (watcherLook sets the intensities every frame).
const fill = new HemisphereLight('rgb(205, 214, 255)', 'rgb(24, 26, 40)', WATCHER_HIDDEN.fill)
group.add(fill)
const lightTarget = new Object3D()
lightTarget.position.set(0, WATCHER_MODEL_HEIGHT * 0.6, 0)
group.add(lightTarget)
const key = new DirectionalLight('rgb(255, 246, 232)', WATCHER_HIDDEN.key)
key.position.set(1.5, WATCHER_MODEL_HEIGHT * 1.25, 4)
key.target = lightTarget
group.add(key)
const rim = new DirectionalLight('rgb(170, 190, 255)', WATCHER_HIDDEN.rim)
rim.position.set(-2, WATCHER_MODEL_HEIGHT, -4)
rim.target = lightTarget
group.add(rim)

// One white radial texture for the eye lights and the haze; the tint comes from the material.
function createSoftDiscTexture(): CanvasTexture {
    const size = 128
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
        const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
        grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.45)')
        grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.08)')
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, size, size)
    }
    const texture = new CanvasTexture(canvas)
    texture.minFilter = LinearFilter
    return texture
}
const softDisc = createSoftDiscTexture()
const discGeo = new PlaneGeometry(1, 1)

// Eye lights: per eye a small pale core in a wider, cooler halo, both facing
// the camera. They start at the placeholder's eyes and move to the model's
// eye bones once it is in. The bones sit inside the large head, so each
// light is drawn towards the camera from its eye, far enough to clear the
// head from any angle (same place on screen, in front of the face).
const EYE_FORWARD = 0.9
const EYE_HALO = 0.45
const eyeCoreMat = new MeshBasicMaterial({
    map: softDisc, color: 'rgb(235, 248, 255)', transparent: true, opacity: WATCHER_HIDDEN.eyes,
    blending: AdditiveBlending, depthWrite: false,
})
const eyeHaloMat = new MeshBasicMaterial({
    map: softDisc, color: 'rgb(120, 200, 255)', transparent: true, opacity: WATCHER_HIDDEN.eyes * EYE_HALO,
    blending: AdditiveBlending, depthWrite: false,
})
const eyeLights = [-1, 1].map((side) => {
    const light = new Group()
    const halo = new Mesh(discGeo, eyeHaloMat)
    halo.scale.set(1.0, 0.5, 1)
    const core = new Mesh(discGeo, eyeCoreMat)
    core.scale.set(0.4, 0.2, 1)
    light.add(halo, core)
    light.position.set(side * 0.13, 3.36, 0.34)
    body.add(light)
    return light
})
/** The eyes themselves, in the body's space. */
const eyeCentres = eyeLights.map(eye => eye.position.clone())

/** Writes the world position of the first node named `prefix...` into `into`; false when there is none. */
function worldPositionOf(root: Pick<Object3D, 'traverse'>, prefix: string, into: Vector3): boolean {
    let found = false
    root.traverse((node) => {
        if (found || !node.name.startsWith(prefix)) return
        node.getWorldPosition(into)
        found = true
    })
    return found
}

function placeEyeLights(model: Pick<Object3D, 'traverse'>) {
    body.updateWorldMatrix(true, true)
    const at = new Vector3()
    for (const [index, side] of (['Left', 'Right'] as const).entries()) {
        const centre = eyeCentres[index]
        if (!centre || !worldPositionOf(model, `${side}Eye`, at)) continue
        centre.copy(body.worldToLocal(at))
    }
}

// Haze: soft additive clouds around the hem and behind the shoulders, in the
// scene's nebula tints, so he sinks into the background instead of standing on it.
const HAZE: ReadonlyArray<{ at: [number, number, number], size: number, opacity: number }> = [
    { at: [0.1, 0.2, 0.8], size: 3.8, opacity: 0.16 },
    { at: [-0.9, 0.9, 0.5], size: 3.0, opacity: 0.12 },
    { at: [0.9, 1.3, 0.6], size: 2.8, opacity: 0.11 },
    { at: [0, 2.1, 0.7], size: 2.2, opacity: 0.06 },
    { at: [-1.2, 2.6, -0.5], size: 2.8, opacity: 0.12 },
    { at: [1.2, 2.9, -0.5], size: 2.6, opacity: 0.1 },
]
const DEFAULT_HAZE_TINTS = ['rgb(99, 102, 241)', 'rgb(20, 184, 166)', 'rgb(128, 90, 213)']
const hazeTints = props.colors?.nebulae?.length ? props.colors.nebulae : DEFAULT_HAZE_TINTS
const hazeMats: MeshBasicMaterial[] = []
const haze = HAZE.map(({ at, size, opacity }, index) => {
    const material = new MeshBasicMaterial({
        map: softDisc, color: hazeTints[index % hazeTints.length], transparent: true, opacity,
        blending: AdditiveBlending, depthWrite: false,
    })
    hazeMats.push(material)
    const puff = new Mesh(discGeo, material)
    puff.position.set(...at)
    puff.scale.set(size, size, 1)
    group.add(puff)
    return puff
})

function disposeFigure(root: Pick<Object3D, 'traverse'>) {
    root.traverse((node) => {
        if (!(node instanceof Mesh)) return
        node.geometry.dispose()
        const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material]
        for (const material of materials) {
            if (material instanceof MeshStandardMaterial) material.map?.dispose()
            material.dispose()
        }
        if (node instanceof SkinnedMesh) node.skeleton.dispose()
    })
}

let unmounted = false
emit('variant', 'figure')

// The parsed model is cached and its clones share geometry, materials and
// textures, so only the placeholder is disposed here, never the model.
loadWatcherModel().then((model) => {
    if (unmounted) return
    body.remove(placeholder)
    disposeFigure(placeholder)
    body.add(model)
    placeEyeLights(model)
    emit('variant', 'model')
}, (error: unknown) => {
    // Offline or missing file: the placeholder figure stays.
    if (import.meta.dev) console.info('[watcher] 3D model unavailable, the placeholder figure stays', error)
})

const { camera } = useTres()
const { onBeforeRender } = useLoop()
let elapsed = 0
let reveal = 0
const toCamera = new Vector3()

onBeforeRender(({ delta }) => {
    const animate = props.motion.animateBackground
    if (animate) elapsed += delta
    const { breath, bob } = watcherIdle(elapsed, animate)
    body.scale.set(1, breath, 1)
    body.position.y = bob

    reveal = stepReveal(reveal, props.revealed, delta)
    const look = watcherLook(reveal)
    fill.intensity = look.fill
    key.intensity = look.key
    rim.intensity = look.rim
    eyeCoreMat.opacity = look.eyes
    eyeHaloMat.opacity = look.eyes * EYE_HALO
    for (const [index, puff] of haze.entries()) {
        const spec = HAZE[index]
        const material = hazeMats[index]
        if (!spec || !material) continue
        material.opacity = spec.opacity * look.haze
        // A slow drift, each cloud on its own phase.
        puff.position.x = spec.at[0] + Math.sin(elapsed * 0.05 * Math.PI * 2 + index * 1.7) * 0.12
        puff.position.y = spec.at[1] + Math.sin(elapsed * 0.04 * Math.PI * 2 + index * 2.3) * 0.08
    }
    if (camera.value) {
        const dx = camera.value.position.x - group.position.x
        const dz = camera.value.position.z - group.position.z
        group.rotation.y = Math.atan2(dx, dz)
        for (const [index, eye] of eyeLights.entries()) {
            const centre = eyeCentres[index]
            if (!centre) continue
            body.worldToLocal(toCamera.copy(camera.value.position)).sub(centre).normalize()
            eye.position.copy(centre).addScaledVector(toCamera, EYE_FORWARD)
            eye.lookAt(camera.value.position)
        }
    }
})

onUnmounted(() => {
    unmounted = true
    disposeFigure(placeholder)
    key.dispose(); rim.dispose(); fill.dispose()
    softDisc.dispose(); discGeo.dispose(); eyeCoreMat.dispose(); eyeHaloMat.dispose()
    for (const material of hazeMats) material.dispose()
})
</script>
