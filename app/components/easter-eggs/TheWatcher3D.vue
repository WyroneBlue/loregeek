<template>
    <primitive :object="group" />
</template>

<script setup lang="ts">
/**
 * The Watcher as a 3D model (watcherStyle "3d"), lit by its own soft key, rim
 * and fill light so he reads on every scene theme. The textured model is
 * loaded from public/models/watcher, lazily on the first spawn and cached
 * (utils/watcherModel.ts: GLTFLoader is fetched only then, normalised to
 * WATCHER_MODEL_HEIGHT with its feet at y = 0). The figure built from
 * primitives below (robe, mantle, high collar, bald head) shows at once as a
 * placeholder and stays if the model cannot be loaded.
 * Only standard (lit) materials, no additive blending, no halo or particles.
 * Calm idle: a slow breath and a small bob; under reduced motion he stands
 * still. He always turns to face the camera.
 *
 * Model: "Watcher(Textured)(Rigged)" by 3D MODELS (@3dworldz, Sketchfab),
 * CC BY 4.0, optimised. See public/models/watcher/CREDITS.txt and Settings > Over.
 */
import {
    Group, Mesh, SkinnedMesh, LatheGeometry, SphereGeometry, TorusGeometry, Vector2, Object3D,
    MeshStandardMaterial, HemisphereLight, DirectionalLight, DoubleSide,
} from 'three'
import type { Material } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import type { SceneMotion } from '~/utils/view3d'
import type { WatcherVariant } from '~/types/universe'
import { loadWatcherModel, watcherIdle, WATCHER_MODEL_HEIGHT } from '~/utils/watcherModel'

const props = withDefaults(defineProps<{
    position: [number, number, number]
    scale?: number
    motion?: SceneMotion
}>(), { scale: 8.0, motion: () => ({ animateCamera: true, animateBackground: true }) })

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

// Own soft lighting (the rest of the scene is unlit): a cool hemisphere fill,
// a warm key from the front and a cool rim from behind for the silhouette, so
// he reads on all six scene themes (all of them have a dark background).
const fill = new HemisphereLight('rgb(205, 214, 255)', 'rgb(24, 26, 40)', 1.3)
group.add(fill)
const lightTarget = new Object3D()
lightTarget.position.set(0, WATCHER_MODEL_HEIGHT * 0.6, 0)
group.add(lightTarget)
const key = new DirectionalLight('rgb(255, 246, 232)', 2.0)
key.position.set(1.5, WATCHER_MODEL_HEIGHT * 1.25, 4)
key.target = lightTarget
group.add(key)
const rim = new DirectionalLight('rgb(170, 190, 255)', 1.1)
rim.position.set(-2, WATCHER_MODEL_HEIGHT, -4)
rim.target = lightTarget
group.add(rim)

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
    emit('variant', 'model')
}, (error: unknown) => {
    // Offline or missing file: the placeholder figure stays.
    if (import.meta.dev) console.info('[watcher] 3D model unavailable, the placeholder figure stays', error)
})

const { camera } = useTres()
const { onBeforeRender } = useLoop()
let elapsed = 0

onBeforeRender(({ delta }) => {
    const animate = props.motion.animateBackground
    if (animate) elapsed += delta
    const { breath, bob } = watcherIdle(elapsed, animate)
    body.scale.set(1, breath, 1)
    body.position.y = bob
    if (camera.value) {
        const dx = camera.value.position.x - group.position.x
        const dz = camera.value.position.z - group.position.z
        group.rotation.y = Math.atan2(dx, dz)
    }
})

onUnmounted(() => {
    unmounted = true
    disposeFigure(placeholder)
    key.dispose(); rim.dispose(); fill.dispose()
})
</script>
