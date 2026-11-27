<template>
    <primitive :object="group" />
</template>

<script setup lang="ts">
/**
 * The Watcher as a 3D model (watcherStyle "3d"), lit by its own soft key and
 * fill light. The textured model is loaded from public/models/watcher; the
 * figure built from primitives below (robe, mantle, high collar, bald head)
 * shows at once as a placeholder and stays if the model cannot be loaded.
 * Only standard (lit) materials, no additive blending, no halo or particles.
 * Under reduced motion he does not breathe; he always turns to face the camera.
 *
 * Model: "Watcher(Textured)(Rigged)" by 3dworldz (Sketchfab), CC BY 4.0.
 * See public/models/watcher/CREDITS.txt.
 */
import {
    Box3, Group, Mesh, SkinnedMesh, LatheGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3, Object3D,
    MeshStandardMaterial, HemisphereLight, DirectionalLight, DoubleSide,
} from 'three'
import type { Material } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { useRenderLoop, useTres } from '@tresjs/core'
import type { SceneMotion } from '~/utils/view3d'

const props = withDefaults(defineProps<{
    position: [number, number, number]
    scale?: number
    motion?: SceneMotion
}>(), { scale: 8.0, motion: () => ({ animateCamera: true, animateBackground: true }) })

const group = new Group()
group.position.set(...props.position)
const s = props.scale
group.scale.setScalar(s)

const MODEL_URL = '/models/watcher/watcher.glb'
// Height in local units, feet at y = 0: the sprite and the click area in TheWatcher assume it.
const FIGURE_HEIGHT = 4

const placeholder = new Group()
group.add(placeholder)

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

// Own soft lighting: only these lit materials react; the rest of the scene is unlit.
const fill = new HemisphereLight('rgb(201, 211, 255)', 'rgb(21, 24, 44)', 0.9)
group.add(fill)
const key = new DirectionalLight('rgb(255, 255, 255)', 1.6)
key.position.set(1.5, 5, 4)
const keyTarget = new Object3D()
keyTarget.position.set(0, 2.5, 0)
group.add(keyTarget)
key.target = keyTarget
group.add(key)

function disposeFigure(root: Object3D) {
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

/** Scales the loaded model to FIGURE_HEIGHT and stands it on the group's origin. */
function fitModel(root: Object3D): Group | null {
    root.updateMatrixWorld(true)
    const box = new Box3().setFromObject(root, true)
    const size = box.getSize(new Vector3())
    if (!Number.isFinite(size.y) || size.y <= 0) return null
    const centre = box.getCenter(new Vector3())
    const factor = FIGURE_HEIGHT / size.y
    const fitted = new Group()
    fitted.scale.setScalar(factor)
    fitted.position.set(-centre.x * factor, -box.min.y * factor, -centre.z * factor)
    fitted.add(root)
    return fitted
}

let model: Object3D | null = null
let unmounted = false

new GLTFLoader().loadAsync(MODEL_URL).then((gltf) => {
    const fitted = unmounted ? null : fitModel(gltf.scene)
    if (!fitted) {
        disposeFigure(gltf.scene)
        return
    }
    model = gltf.scene
    group.remove(placeholder)
    disposeFigure(placeholder)
    group.add(fitted)
}, () => {
    // Offline or missing file: the placeholder figure stays.
})

const { camera } = useTres()
const { onLoop } = useRenderLoop()
let elapsed = 0

onLoop(({ delta }) => {
    if (props.motion.animateBackground) elapsed += delta
    group.scale.setScalar(s * (1 + Math.sin(elapsed * 0.2 * Math.PI * 2) * 0.01))
    if (camera.value) {
        const dx = camera.value.position.x - group.position.x
        const dz = camera.value.position.z - group.position.z
        group.rotation.y = Math.atan2(dx, dz)
    }
})

onUnmounted(() => {
    unmounted = true
    disposeFigure(placeholder)
    if (model) disposeFigure(model)
    key.dispose(); fill.dispose()
})
</script>
